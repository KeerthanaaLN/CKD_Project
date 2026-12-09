import cds from "@sap/cds";

const {
    SELECT,
    INSERT,
    UPDATE,
    UPSERT,
    DELETE
} = cds.ql;

export default cds.service.impl(function () {

    const {
        QPRRequestDraft,
        QPRHeader,
        QPRApprvHeaderItem,
        QPRDocument,
        QPRInvoiceCounter,
        HeaderItemSet,
        SalesInvoiceSet,
        RoleAssignment,
        QPRStageMaster,
        QPRStageApproverMapping,
        QPRWorkflowTask

    } = cds.entities("ckd.qpr");

    // =============================================
    // VALIDATE INVOICE MAPPING
    // =============================================

    async function createWorkflowTask(
        tx,
        req,
        oQPR,
        sStage
    ) {

        const oStage = await tx.run(

            SELECT.one.from(QPRStageMaster).where({
                Stage: sStage,
                Active: true
            })

        );

        if (!oStage) {

            return req.reject(
                400,
                "Workflow stage is not configured: " + sStage
            );

        }

        const aApprovers = await tx.run(

            SELECT.from(QPRStageApproverMapping).where({

                AssemblerId: oQPR.AssemblerId,
                Stage: sStage,
                Active: true

            })

        );

        if (!aApprovers.length) {

            return req.reject(
                400,
                "No approver assigned for " +
                oQPR.AssemblerId + " at Stage " + sStage
            );

        }

        const aTasks = [];

        for (const oApprover of aApprovers) {

            const oRole = await tx.run(

                SELECT.one.from(RoleAssignment).where({

                    MailAddress: oApprover.ApproverMail,
                    NewRole: oStage.RoleName

                })

            );

            if (!oRole) {

                return req.reject(
                    400,
                    "Required role is missing for " +
                    oApprover.ApproverMail
                );

            }

            aTasks.push({

                TaskId: cds.utils.uuid(),

                QprNumber: oQPR.QprNumber,

                InvoiceNo: oQPR.InvoiceNo,

                SalesClaim: oQPR.SalesClaim,

                AssemblerId: oQPR.AssemblerId,

                Stage: sStage,

                StageName: oStage.StageName,

                ApproverMail: oApprover.ApproverMail,

                RoleName: oStage.RoleName,

                TaskStatus: "PENDING",

                AssignedAt: new Date().toISOString()

            });

        }

        await tx.run(

            INSERT.into(QPRWorkflowTask).entries(aTasks)

        );

        return aTasks;

    }

    async function validateInvoice(
        tx,
        req,
        Mail,
        InvoiceNo,
        SalesClaim
    ) {

        if (!Mail || !InvoiceNo || !SalesClaim) {

            return req.reject(
                400,
                "Email, Invoice Number and Sales Order are required."
            );

        }

        const record = await tx.run(

            SELECT.one.from(SalesInvoiceSet).where({

                Mail: Mail,
                InvoiceNo: InvoiceNo,
                SalesOrder: SalesClaim

            })

        );

        if (!record) {

            return req.reject(
                403,
                "Invoice is not mapped to the specified email."
            );

        }

        return record;

    }

    async function calculateAvailableQuantity(
        tx,
        InvoiceNo,
        SalesClaim,
        oMaster
    ) {

        const aClaims = await tx.run(

            SELECT.from(QPRApprvHeaderItem).where({

                InvoiceNo: InvoiceNo,
                SalesClaim: SalesClaim,

                ModelFamily: oMaster.ModelFamily,
                ModelCode: oMaster.ModelCode,
                CaseNumber: oMaster.CaseNumber

            })

        );

        let nConsumedQty = 0;

        for (const oClaim of aClaims) {

            const sStatus = String(
                oClaim.OverallStat || ""
            ).toUpperCase();

            // Rejected and cancelled claims
            // do not consume the billed quantity.

            if (
                sStatus === "REJECTED" ||
                sStatus === "CANCELLED"
            ) {
                continue;
            }

            // Final approved quantity

            if (
                sStatus === "APPROVED" ||
                sStatus === "COMPLETED"
            ) {

                nConsumedQty += Number(
                    oClaim.ApprvdQty || 0
                );

            } else {

                // Pending claims reserve quantity

                nConsumedQty += Number(
                    oClaim.ClaimQty || 0
                );

            }

        }

        const nBilledQty = Number(oMaster.BilledQty);

        const nAvailableQty = Math.max(

            0,

            Math.round(
                (nBilledQty - nConsumedQty) * 1000
            ) / 1000

        );

        return {

            ModelFamily: oMaster.ModelFamily,

            ModelCode: oMaster.ModelCode,

            CaseNumber: oMaster.CaseNumber,

            BilledQty: nBilledQty,

            ConsumedQty: nConsumedQty,

            AvailableQty: nAvailableQty

        };

    }

    this.on(
        "getAvailableClaimQuantity",
        async function (req) {

            const {
                Mail,
                InvoiceNo,
                SalesClaim
            } = req.data;

            const tx = cds.tx(req);

            await validateInvoice(
                tx,
                req,
                Mail,
                InvoiceNo,
                SalesClaim
            );

            const aMasterItems = await tx.run(

                SELECT.from(HeaderItemSet).where({

                    Mail: Mail,

                    InvoiceNo: InvoiceNo,

                    SalesClaim: SalesClaim

                })

            );

            const aResult = [];

            for (const oMaster of aMasterItems) {

                const oQuantity =
                    await calculateAvailableQuantity(

                        tx,
                        InvoiceNo,
                        SalesClaim,
                        oMaster

                    );

                aResult.push(oQuantity);

            }

            return aResult;

        }
    );


    // Common approval workflow: stage-specific validation, shared persistence.
    const approvalConfig = {
        "02": { role: "QPR Acceptance CKD Assembler Quality", user: "Approval1", date: "DateApproved1", remarks: "QprAcceptRem", fields: ["ItemNo", "DefectType"] },
        "03": { role: "Manufacturing Quality", user: "Approval2", date: "DateApproved2", remarks: "QualityRemarks", fields: ["ItemNo", "Accepted", "ApprvdQty", "Commodity", "Ownership"] }
    };

    this.on("processQPRApproval", async function (req) {
        const { Mail, QprNumber, InvoiceNo, SalesClaim, Stage, Decision, Remarks, Items } = req.data;
        const tx = cds.tx(req);
        const now = new Date().toISOString();
        const remarks = String(Remarks || "").trim();
        if (!Mail || !QprNumber || !InvoiceNo || !SalesClaim || !Stage)
            return req.reject(400, "Email, QPR details and stage are mandatory.");
        if (!["APPROVE", "REJECT"].includes(Decision))
            return req.reject(400, "Invalid approval decision.");
        if (!remarks || remarks.length > 100)
            return req.reject(400, "Remarks are mandatory and must not exceed 100 characters.");
        if (!Array.isArray(Items) || !Items.length)
            return req.reject(400, "No line items received.");
        const config = approvalConfig[Stage];
        if (!config) return req.reject(501, "Business logic is not configured for Stage " + Stage);
        const key = { QprNumber, InvoiceNo, SalesClaim };
        const header = await tx.run(SELECT.one.from(QPRHeader).where(key).forUpdate());
        if (!header) return req.reject(404, "QPR Header not found.");
        if (header.CurrentStep !== Stage || header.OverallStat !== "PENDING")
            return req.reject(409, "QPR is no longer pending at this stage.");
        const stage = await tx.run(SELECT.one.from(QPRStageMaster).where({ Stage, Active: true }));
        if (!stage || stage.RoleName !== config.role)
            return req.reject(400, "Workflow role configuration mismatch.");
        const role = await tx.run(SELECT.one.from(RoleAssignment).where({ MailAddress: Mail, NewRole: config.role }));
        if (!role) return req.reject(403, "User is not authorized for " + config.role);
        const mapping = await tx.run(SELECT.one.from(QPRStageApproverMapping).where({ AssemblerId: header.AssemblerId, Stage, ApproverMail: Mail, Active: true }));
        if (!mapping) return req.reject(403, "You are not assigned to this assembler.");
        const task = await tx.run(SELECT.one.from(QPRWorkflowTask).where({ ...key, Stage, ApproverMail: Mail, TaskStatus: "PENDING" }));
        if (!task) return req.reject(403, "No pending workflow task assigned to you.");
        const rows = await tx.run(SELECT.from(QPRApprvHeaderItem).where({ ...key, CurrentStep: Stage, OverallStat: "PENDING" }));
        if (!rows.length) return req.reject(404, "No pending line items found.");
        const inputs = new Map();
        for (const item of Items) {
            if (!item || !item.ItemNo || inputs.has(item.ItemNo))
                return req.reject(400, "Invalid or duplicate item number.");
            for (const field of Object.keys(item)) {
                if (item[field] != null && !config.fields.includes(field))
                    return req.reject(400, field + " cannot be modified at Stage " + Stage);
            }
            inputs.set(item.ItemNo, item);
        }
        if (inputs.size !== rows.length || rows.some(row => !inputs.has(row.ItemNo)))
            return req.reject(400, "All pending line items must be submitted.");
        const processed = [];
        for (const row of rows) {
            const item = inputs.get(row.ItemNo);
            let accepted, partial = false;
            const data = {};
            if (Stage === "02") {
                if (!["Accept", "Reject"].includes(item.DefectType))
                    return req.reject(400, "Select Defect Status for item " + row.ItemNo);
                accepted = item.DefectType === "Accept";
                data.DefectType = item.DefectType;
            } else {
                if (typeof item.Accepted !== "boolean")
                    return req.reject(400, "Invalid approval selection for item " + row.ItemNo);
                accepted = item.Accepted;
                if (accepted) {
                    const qty = Number(item.ApprvdQty), claim = Number(row.ClaimQty);
                    if (!Number.isFinite(qty) || !Number.isFinite(claim) || qty <= 0 || qty > claim || Math.abs(qty * 1000 - Math.round(qty * 1000)) > 0.000001 || (String(row.Uom).toUpperCase() === "NOS" && !Number.isInteger(qty)))
                        return req.reject(400, "Invalid Approved Quantity for item " + row.ItemNo);
                    const commodity = String(item.Commodity || "").trim();
                    if (!commodity || commodity.length > 100)
                        return req.reject(400, "Select Commodity for item " + row.ItemNo);
                    if (!["QPR Responsible - RE", "QPR Responsible - Assembler"].includes(item.Ownership))
                        return req.reject(400, "Select Ownership for item " + row.ItemNo);
                    Object.assign(data, { ApprvdQty: qty, Commodity: commodity, Ownership: item.Ownership, OwnershipName: item.Ownership === "QPR Responsible - RE" ? "Royal Enfield" : header.AssemblerName || "" });
                    partial = qty < claim;
                }
            }
            processed.push({ row, accepted, partial, data });
        }
        const approved = processed.filter(x => x.accepted).length;
        const rejected = processed.length - approved;
        if (Decision === "APPROVE" && !approved) return req.reject(400, "All line items are rejected. Please click Reject.");
        if (Decision === "REJECT" && approved) return req.reject(400, "Accepted line items are available. Please click Approve.");
        const final = stage.IsFinal === true;
        const next = approved && !final ? stage.NextStage : "";
        if (approved && !final) {
            if (!next || next === Stage) return req.reject(400, "Invalid next workflow stage.");
            const nextStage = await tx.run(SELECT.one.from(QPRStageMaster).where({ Stage: next, Active: true }));
            if (!nextStage) return req.reject(400, "Next workflow stage is not configured.");
        }
        const partial = approved > 0 && (rejected > 0 || processed.some(x => x.partial || x.row.PartialApproval));
        for (const x of processed) {
            const data = { ...x.data, ApprovalFlag: x.accepted, PartialApproval: Boolean(x.row.PartialApproval || partial), [config.user]: Mail, [config.date]: now, [config.remarks]: remarks, CurrentStep: x.accepted && next ? next : Stage, OverallStat: !x.accepted ? "REJECTED" : final ? "COMPLETED" : "PENDING" };
            if (!x.accepted) data.ApprvdQty = 0;
            const count = await tx.run(UPDATE(QPRApprvHeaderItem).set(data).where({ ...key, ItemNo: x.row.ItemNo, CurrentStep: Stage, OverallStat: "PENDING" }));
            if (count !== 1) return req.reject(409, "Line item already modified: " + x.row.ItemNo);
        }
        const overall = !approved ? "REJECTED" : final ? "COMPLETED" : "PENDING";
        const count = await tx.run(UPDATE(QPRHeader).set({ CurrentStep: next || Stage, OverallStat: overall, Status: !approved ? "R" : final ? "C" : "P" }).where({ ...key, CurrentStep: Stage, OverallStat: "PENDING" }));
        if (count !== 1) return req.reject(409, "QPR has already been processed.");
        const taskCount = await tx.run(UPDATE(QPRWorkflowTask).set({ TaskStatus: approved ? "COMPLETED" : "REJECTED", ActionAt: now, ActionBy: Mail, Remarks: remarks }).where({ TaskId: task.TaskId, TaskStatus: "PENDING" }));
        if (taskCount !== 1) return req.reject(409, "Workflow task already processed.");
        await tx.run(UPDATE(QPRWorkflowTask).set({ TaskStatus: "CANCELLED", ActionAt: now, ActionBy: Mail, Remarks: "Stage processed by another assigned approver." }).where({ ...key, Stage, TaskStatus: "PENDING" }));
        if (next) await createWorkflowTask(tx, req, header, next);
        const message = `QPR ${QprNumber} ${!approved ? "rejected" : final ? "completed" : "approved"} successfully.`;
        return { success: true, message, ...key, CurrentStage: Stage, NextStage: next, ApprovedItems: approved, RejectedItems: rejected, OverallStat: overall };
    });

    // =============================================
    // SAVE OR UPDATE QPR DRAFT
    // =============================================

    this.on("saveQPRDraft", async function (req) {

        const {
            Mail,
            InvoiceNo,
            SalesClaim,
            HeaderData,
            ItemData
        } = req.data;

        const tx = cds.tx(req);

        await validateInvoice(
            tx,
            req,
            Mail,
            InvoiceNo,
            SalesClaim
        );

        let header;
        let items;

        try {

            header = JSON.parse(HeaderData);
            items = JSON.parse(ItemData);

        } catch (error) {

            return req.reject(
                400,
                "Invalid draft data."
            );

        }

        if (
            !header ||
            typeof header !== "object" ||
            Array.isArray(header) ||
            !Array.isArray(items)
        ) {

            return req.reject(
                400,
                "Invalid header or line item data."
            );

        }

        if (
            header.InvoiceNo !== InvoiceNo ||
            header.SalesClaim !== SalesClaim
        ) {

            return req.reject(
                400,
                "Draft invoice details do not match."
            );

        }

        // Check whether draft already exist

        const existingDraft = await tx.run(

            SELECT.one.from(QPRRequestDraft).where({

                Mail,
                InvoiceNo,
                SalesClaim

            })

        );

        const now = new Date().toISOString();

        // Insert new draft or update existing draft

        await tx.run(

            UPSERT.into(QPRRequestDraft).entries({

                Mail: Mail,

                InvoiceNo: InvoiceNo,

                SalesClaim: SalesClaim,

                HeaderData: JSON.stringify(header),

                ItemData: JSON.stringify(items),

                DraftStatus: "DRAFT",

                CreatedBy:
                    existingDraft?.CreatedBy || Mail,

                CreatedAt:
                    existingDraft?.CreatedAt || now,

                ModifiedBy: Mail,

                ModifiedAt: now

            })

        );

        console.log("Draft saved successfully:", {

            Mail,
            InvoiceNo,
            SalesClaim

        });

        return true;

    });

    // =============================================
    // DELETE QPR DRAFT
    // =============================================

    this.on("deleteQPRDraft", async function (req) {

        const {
            Mail,
            InvoiceNo,
            SalesClaim
        } = req.data;

        const tx = cds.tx(req);

        // Validate invoice and email mapping

        await validateInvoice(
            tx,
            req,
            Mail,
            InvoiceNo,
            SalesClaim
        );

        // Delete existing draft for selected invoice

        await tx.run(

            DELETE.from(QPRRequestDraft).where({

                Mail: Mail,

                InvoiceNo: InvoiceNo,

                SalesClaim: SalesClaim

            })

        );

        console.log("QPR Draft deleted:", {
            Mail,
            InvoiceNo,
            SalesClaim
        });

        return true;

    });

    // =============================================
    // FETCH EXISTING QPR DRAFT
    // =============================================

    // =============================================
    // FETCH EXISTING QPR DRAFT
    // =============================================

    this.on("getQPRDraft", async function (req) {

        const {
            Mail,
            InvoiceNo,
            SalesClaim
        } = req.data;

        const tx = cds.tx(req);

        await validateInvoice(
            tx,
            req,
            Mail,
            InvoiceNo,
            SalesClaim
        );

        const draft = await tx.run(

            SELECT.one.from(QPRRequestDraft).where({

                Mail,
                InvoiceNo,
                SalesClaim

            })

        );

        // No draft found

        if (!draft) {

            return {

                exist: false,

                HeaderData: "",

                ItemData: "",

                ModifiedAt: null

            };

        }

        // Existing draft found

        return {

            exist: true,

            HeaderData: draft.HeaderData,

            ItemData: draft.ItemData,

            ModifiedAt: draft.ModifiedAt

        };

    });
    // =============================================
    // SUBMIT QPR REQUEST
    // =============================================

    this.on("submitQPR", async function (req) {

        const {
            Mail,
            InvoiceNo,
            SalesClaim,
            HeaderData,
            ItemData
        } = req.data;

        const tx = cds.tx(req);

        // =============================================
        // 1. VALIDATE INVOICE MAPPING
        // =============================================

        await validateInvoice(
            tx,
            req,
            Mail,
            InvoiceNo,
            SalesClaim
        );

        // =============================================
        // 2. VALIDATE ASSEMBLER ROLE
        // =============================================

        const oRole = await tx.run(

            SELECT.one.from(RoleAssignment).where({

                MailAddress: Mail,

                NewRole: "Assembler"

            })

        );

        if (!oRole) {

            return req.reject(
                403,
                "User is not authorized as an Assembler."
            );

        }

        // =============================================
        // 3. PARSE SUBMISSION DATA
        // =============================================

        let oHeader;
        let aItems;

        try {

            oHeader = JSON.parse(HeaderData);

            aItems = JSON.parse(ItemData);

        } catch (error) {

            return req.reject(
                400,
                "Invalid QPR submission data."
            );

        }

        if (
            !oHeader ||
            typeof oHeader !== "object" ||
            Array.isArray(oHeader) ||
            !Array.isArray(aItems) ||
            !aItems.length
        ) {

            return req.reject(
                400,
                "Please select at least one line item."
            );

        }

        if (aItems.length > 9999) {

            return req.reject(
                400,
                "Maximum line item count exceeded."
            );

        }

        if (
            oHeader.InvoiceNo !== InvoiceNo ||
            oHeader.SalesClaim !== SalesClaim
        ) {

            return req.reject(
                400,
                "Invoice and Sales Order details do not match."
            );

        }

        // =============================================
        // 4. VALIDATE HEADER FIELDS
        // =============================================

        const aRequiredHeaderFields = [

            "InvoiceNo",
            "SalesClaim",
            "ContRecptDate",
            "UnpackDate",
            "Department",
            "Plant"

        ];

        for (const sField of aRequiredHeaderFields) {

            if (!String(oHeader[sField] ?? "").trim()) {

                return req.reject(
                    400,
                    sField + " is mandatory."
                );

            }

        }

        const dNow = new Date();

        const sNow = dNow.toISOString();

        const aTodayParts = new Intl.DateTimeFormat(
            "en-GB",
            {
                timeZone: "Asia/Kolkata",
                day: "2-digit",
                month: "2-digit",
                year: "numeric"
            }
        ).formatToParts(dNow);

        const getTodayPart = type =>
            aTodayParts.find(p => p.type === type).value;

        const sToday =

            getTodayPart("year") + "-" +
            getTodayPart("month") + "-" +
            getTodayPart("day");

        const isValidDate = function (value) {

            if (
                typeof value !== "string" ||
                !/^\d{4}-\d{2}-\d{2}$/.test(value)
            ) {

                return false;

            }

            const dDate = new Date(
                value + "T00:00:00Z"
            );

            return (

                !isNaN(dDate.getTime()) &&

                dDate.toISOString().slice(0, 10) === value

            );

        };

        if (
            !isValidDate(oHeader.ContRecptDate) ||
            !isValidDate(oHeader.UnpackDate)
        ) {

            return req.reject(
                400,
                "Invalid Container Receipt or Unpacking Date."
            );

        }

        if (oHeader.UnpackDate < oHeader.ContRecptDate) {

            return req.reject(
                400,
                "Unpacking Date cannot be before Container Receipt Date."
            );

        }

        if (
            oHeader.ContRecptDate > sToday ||
            oHeader.UnpackDate > sToday
        ) {

            return req.reject(
                400,
                "Future dates are not allowed."
            );

        }

        // =============================================
        // 5. FETCH ORIGINAL INVOICE MASTER DATA
        // =============================================

        const aMasterItems = await tx.run(

            SELECT.from(HeaderItemSet).where({

                Mail,
                InvoiceNo,
                SalesClaim

            })

        );

        if (!aMasterItems.length) {

            return req.reject(
                404,
                "Invoice item details not found."
            );

        }

        const oMasterHeader = aMasterItems[0];

        const aMasterHeaderFields = [

            "AssemblerId",
            "AssemblerName",
            "Country",
            "CountryCode",
            "Currency",
            "CurrencySd"

        ];

        for (const sField of aMasterHeaderFields) {

            if (!String(oMasterHeader[sField] ?? "").trim()) {

                return req.reject(
                    400,
                    "Missing invoice master field: " + sField
                );

            }

        }

        const bConsistentMaster = aMasterItems.every(
            row => aMasterHeaderFields.every(
                field => row[field] === oMasterHeader[field]
            )
        );

        if (!bConsistentMaster) {

            return req.reject(
                400,
                "Inconsistent invoice master data."
            );

        }

        // =============================================
        // 6. LOCK AND INCREMENT INVOICE COUNTER
        // =============================================

        const oCounterKey = {

            InvoiceNo,
            SalesClaim

        };

        const oCounter = await tx.run(

            SELECT.one.from(QPRInvoiceCounter)

                .where(oCounterKey)

                .forUpdate()

        );

        const iProcessingCount = oCounter

            ? Number(oCounter.ProcessingCount) + 1

            : 1;

        if (
            !Number.isInteger(iProcessingCount) ||
            iProcessingCount < 1 ||
            iProcessingCount > 999
        ) {

            return req.reject(
                400,
                "Invalid or maximum invoice processing count reached."
            );

        }

        if (oCounter) {

            await tx.run(

                UPDATE(QPRInvoiceCounter)

                    .set({

                        ProcessingCount: iProcessingCount,

                        LastProcessedAt: sNow

                    })

                    .where(oCounterKey)

            );

        } else {

            // Composite primary key prevents two counter
            // records for the same invoice and sales order.

            await tx.run(

                INSERT.into(QPRInvoiceCounter).entries({

                    ...oCounterKey,

                    ProcessingCount: iProcessingCount,

                    LastProcessedAt: sNow

                })

            );

        }

        // =============================================
        // 7. VALIDATE SELECTED LINE ITEMS
        // =============================================

        const aValidatedItems = [];

        const oSelectedParts = new Set();

        const oSelectedRowIds = new Set();

        for (let i = 0; i < aItems.length; i++) {

            const oItem = aItems[i];

            const iRowNo = i + 1;

            if (
                !oItem ||
                typeof oItem !== "object" ||
                Array.isArray(oItem)
            ) {

                return req.reject(
                    400,
                    "Invalid line item: " + iRowNo
                );

            }

            const aRequiredItemFields = [

                "RowId",
                "ModelFamily",
                "ModelCode",
                "CaseNumber",
                "ClaimQty",
                "PartCond",
                "PackagingCond",
                "NatureDefect",
                "ReplRework",
                "Ownership",
                "Uom"

            ];

            for (const sField of aRequiredItemFields) {

                if (!String(oItem[sField] ?? "").trim()) {

                    return req.reject(

                        400,

                        "Item " + iRowNo +
                        ": " + sField + " is mandatory."

                    );

                }

            }

            if (oSelectedRowIds.has(oItem.RowId)) {

                return req.reject(
                    400,
                    "Duplicate line item detected."
                );

            }

            oSelectedRowIds.add(oItem.RowId);

            // =========================================
            // FIND ORIGINAL PART AND CASE DETAILS
            // =========================================

            const oMaster = aMasterItems.find(row =>

                row.ModelFamily === oItem.ModelFamily &&

                row.ModelCode === oItem.ModelCode &&

                row.CaseNumber === oItem.CaseNumber

            );

            if (!oMaster) {

                return req.reject(

                    400,

                    "Item " + iRowNo +
                    ": Invalid Part Number or Case Number."

                );

            }

            // =========================================
            // DUPLICATE PART VALIDATION
            // =========================================

            if (oSelectedParts.has(oMaster.ModelCode)) {

                return req.reject(

                    400,

                    "Duplicate Part Number: " +
                    oMaster.ModelCode

                );

            }

            oSelectedParts.add(oMaster.ModelCode);

            // =========================================
            // VALIDATE AVAILABLE CLAIM QUANTITY
            // =========================================

            const oQuantity =

                await calculateAvailableQuantity(

                    tx,

                    InvoiceNo,

                    SalesClaim,

                    oMaster

                );

            const nClaimQty = Number(oItem.ClaimQty);

            const nAvailableQty = Number(
                oQuantity.AvailableQty
            );

            if (
                !Number.isFinite(nAvailableQty) ||
                !Number.isFinite(Number(oQuantity.BilledQty)) ||
                !Number.isFinite(Number(oQuantity.ConsumedQty)) ||
                Number(oQuantity.BilledQty) <= 0 ||
                Number(oQuantity.ConsumedQty) < 0
            ) {

                return req.reject(

                    400,

                    "Unable to determine Available Quantity for " +
                    oMaster.ModelCode

                );

            }

            if (
                !Number.isFinite(nClaimQty) ||
                nClaimQty <= 0
            ) {

                return req.reject(

                    400,

                    "Claim Quantity must be greater than zero for " +
                    oMaster.ModelCode

                );

            }

            if (
                Math.abs(
                    nClaimQty * 1000 -
                    Math.round(nClaimQty * 1000)
                ) > 0.000001
            ) {

                return req.reject(
                    400,
                    "Maximum three decimal places are allowed."
                );

            }

            if (nClaimQty > nAvailableQty) {

                return req.reject(

                    400,

                    "Claim Quantity cannot exceed Available Quantity (" +

                    nAvailableQty +

                    ") for Part Number " +

                    oMaster.ModelCode

                );

            }

            if (
                oMaster.Uom === "NOS" &&
                !Number.isInteger(nClaimQty)
            ) {

                return req.reject(

                    400,

                    "Claim Quantity must be a whole number for " +

                    oMaster.ModelCode

                );

            }

            if (oItem.Uom !== oMaster.Uom) {

                return req.reject(
                    400,
                    "Invalid UOM for " + oMaster.ModelCode
                );

            }

            // =========================================
            // STORE VALIDATED ITEM
            // =========================================

            aValidatedItems.push({

                item: oItem,

                master: oMaster,

                claimQty: nClaimQty,

                billedQty: oQuantity.BilledQty,

                consumedQty: oQuantity.ConsumedQty,

                availableQty: nAvailableQty

            });

        }

        // =============================================
        // 8. GENERATE QPR NUMBER
        // =============================================

        // Temporary country and plant mappings.
        // Replace with actual business master mappings.

        const oCountryMapping = {

            BR: "BR1",

            TH: "TH1",

            NP: "NP1"

        };

        const oPlantMapping = {

            "2050": "ORG"

        };

        const sCountryCode =

            oCountryMapping[oMasterHeader.CountryCode];

        const sPlantCode =

            oPlantMapping[oHeader.Plant];

        // =============================================
        // SUPPORT SINGLE AND MULTIPLE MODEL GROUPS
        // =============================================

        const aModelGroups = [
            ...new Set(
                aValidatedItems.map(
                    row => String(
                        row.master.ModelGroup || ""
                    ).trim().toUpperCase()
                )
            )
        ];

        // Validate model groups

        if (
            !aModelGroups.length ||
            aModelGroups.some(
                group => !/^[A-Z0-9]$/.test(group)
            )
        ) {

            return req.reject(
                400,
                "Invalid Model Group configuration."
            );

        }

        // Single model group: A, B, C...
        // Multiple model groups: M

        const sModelGroup =
            aModelGroups.length === 1
                ? aModelGroups[0]
                : "M";

        console.log("Selected Model Groups:", aModelGroups);

        console.log("QPR Model Group:", sModelGroup);

        if (
            !sCountryCode ||
            !sPlantCode ||
            !/^[A-Z0-9]$/.test(sModelGroup)
        ) {

            return req.reject(

                400,

                "QPR Country, Plant or Model configuration is missing."

            );

        }

        // Convert processing count to 001, 002, 003...

        const sSerialNumber = String(

            iProcessingCount

        ).padStart(3, "0");

        // Generate date in DDMMYY format

        const sQPRDate =

            getTodayPart("day") +

            getTodayPart("month") +

            getTodayPart("year").slice(-2);

        // Generate final QPR number

        const sQprNumber = [

            "QPR",

            sCountryCode,

            sSerialNumber,

            sPlantCode,

            sModelGroup,

            sQPRDate

        ].join("_");

        // =============================================
        // 9. PREPARE COMMON HEADER DATA
        // =============================================

        const oCommonData = {

            QprNumber: sQprNumber,

            InvoiceNo: InvoiceNo,

            SalesClaim: SalesClaim,

            Mail: Mail,

            CreatedBy: Mail,

            AssemblerId: oMasterHeader.AssemblerId,

            AssemblerName: oMasterHeader.AssemblerName,

            Country: oMasterHeader.Country,

            CountryCode: oMasterHeader.CountryCode,

            Currency: oMasterHeader.Currency,

            CurrencySd: oMasterHeader.CurrencySd,

            Department: oHeader.Department,

            Plant: oHeader.Plant,

            ContRecptDate:

                oHeader.ContRecptDate + "T00:00:00Z",

            UnpackDate:

                oHeader.UnpackDate + "T00:00:00Z",

            ReqRaiseDate: sNow,

            CurrentStep: "02",

            OverallStat: "PENDING",

            ModeOfTrnsprt: "",

            TotalMatCostRe: 0,

            TotalMatCostAs: 0,

            TotalFrtCostRe: 0,

            TotalFrtCostAs: 0

        };

        // =============================================
        // 10. PREPARE QPR HEADER
        // =============================================

        const oQPRHeader = {

            ...oCommonData,

            ProcessingCount: iProcessingCount,

            Status: "P"

        };

        // =============================================
        // 11. PREPARE QPR APPROVAL HEADER ITEMS
        // =============================================

        const aQPRItems = aValidatedItems.map(

            function (oValidated, iIndex) {

                const oItem = oValidated.item;

                const oMaster = oValidated.master;

                return {

                    ...oCommonData,

                    // Item Number

                    ItemNo: String(

                        iIndex + 1

                    ).padStart(4, "0"),

                    // Model Details

                    ModelFamily: oMaster.ModelFamily,

                    ModelGroup: oMaster.ModelGroup,

                    ModelCode: oMaster.ModelCode,

                    ModelDesc: oMaster.ModelDesc,

                    // Case Details

                    CaseNumber: oMaster.CaseNumber,

                    HuNumber: oMaster.HuNumber,

                    // Quantity Details

                    BilledQty: oValidated.billedQty,

                    ClaimQty: oValidated.claimQty,

                    ApprvdQty: 0,

                    DispatchQty: 0,

                    AcknldgQty: 0,

                    Uom: oMaster.Uom,

                    // Defect Details

                    PartCond: oItem.PartCond,

                    PackagingCond: oItem.PackagingCond,

                    NatureDefect: oItem.NatureDefect,

                    ReplRework: oItem.ReplRework,

                    DefectType: oItem.DefectType || "",

                    Ownership: oItem.Ownership,

                    OwnershipName: oItem.OwnershipName || "",

                    Remarks: oItem.Remarks || "",

                    // Approval Details

                    ApprovalFlag: false,

                    PartialApproval: false,

                    Approval1: "",

                    Approval2: "",

                    Approval3: "",

                    Approval4: "",

                    Approval5: "",

                    DateApproved1: null,

                    DateApproved2: null,

                    DateApproved3: null,

                    DateApproved4: null,

                    DateApproved5: null,

                    // Cost Details

                    UnitCost: 0,

                    UnitCostSd: 0,

                    WeightEa: 0,

                    TotalWeight: 0,

                    // Logistics Details

                    AwbNumber: "",

                    Commodity: "",

                    InvoiceNew: "",

                    SalesClaimNew: "",

                    UpdCaseNumber: "",

                    DispatchPlant: "",

                    DispatchDate: null,

                    LogCostUpdBy: "",

                    LogCostUpdDt: null,

                    // Finance Details

                    FinanceRem: "",

                    FinUpdBy: "",

                    FinUpdDate: null,

                    // Quality Details

                    QualityHeadRemarks: "",

                    QualityRemarks: "",

                    CkdQualityRem: "",

                    QprAcceptRem: "",

                    // Logistics Costing

                    LogisticsCostingRemarks: "",

                    // Spares Details

                    SparesRem: "",

                    SparesUpdBy: "",

                    SparesUpdDt: null,

                    // Project Parts Details

                    ProjectPartsRem: "",

                    ProjectPartsUpdBy: "",

                    ProjectPartsUpdDt: null,

                    ProjectComments: "",

                    // DCD Shipment Details

                    DcdShipmentRem: "",

                    DcdShipmentUpdBy: "",

                    DcdShipUpdDt: null,

                    // Acknowledgement Details

                    AcknowledgedBy: "",

                    AcknowledgedDt: null,

                    AcknowledgedRem: ""

                };

            }

        );

        // =============================================
        // 12. PREPARE QPR DOCUMENTS
        // =============================================

        const aQPRDocuments = [];

        const aAllowedImages = [

            "image/jpeg",

            "image/png",

            "image/webp"

        ];

        const aAllowedVideos = [

            "video/mp4",

            "video/webm"

        ];

        const MAX_IMAGE_SIZE = 2 * 1024 * 1024;

        const MAX_VIDEO_SIZE = 5 * 1024 * 1024;

        for (let i = 0; i < aValidatedItems.length; i++) {

            const oItem = aValidatedItems[i].item;

            const sItemNo = aQPRItems[i].ItemNo;

            const aImages = oItem.Images ?? [];

            const oVideo = oItem.Video || null;

            const oDocumentIds = new Set();

            // =========================================
            // VALIDATE ATTACHMENTS
            // =========================================

            if (!Array.isArray(aImages)) {

                return req.reject(

                    400,

                    "Invalid images for Item " + sItemNo

                );

            }

            if (aImages.length > 5) {

                return req.reject(

                    400,

                    "Maximum 5 images allowed for Item " +

                    sItemNo

                );

            }

            if (!aImages.length && !oVideo) {

                return req.reject(

                    400,

                    "Please attach an image or video for Item " +

                    sItemNo

                );

            }

            // =========================================
            // PREPARE INDIVIDUAL DOCUMENT
            // =========================================

            const prepareDocument = function (

                oAttachment,

                sFileType

            ) {

                if (
                    !oAttachment ||
                    typeof oAttachment !== "object"
                ) {

                    return req.reject(
                        400,
                        "Invalid attachment."
                    );

                }

                const sDocumentId = String(

                    oAttachment.AttachmentId || ""

                );

                const sFilename = String(

                    oAttachment.fileName || ""

                ).trim();

                const sMimeType = String(

                    oAttachment.mimeType || ""

                );

                const sSource = String(

                    oAttachment.src || ""

                );

                const bImage = sFileType === "IMAGE";

                const aAllowedTypes = bImage

                    ? aAllowedImages

                    : aAllowedVideos;

                const nMaxSize = bImage

                    ? MAX_IMAGE_SIZE

                    : MAX_VIDEO_SIZE;

                const rDocumentId = bImage

                    ? /^IMG\d{6}$/

                    : /^VID\d{6}$/;

                // =====================================
                // VALIDATE DOCUMENT ID
                // =====================================

                if (!rDocumentId.test(sDocumentId)) {

                    return req.reject(

                        400,

                        "Invalid Document ID for Item " +

                        sItemNo

                    );

                }

                if (oDocumentIds.has(sDocumentId)) {

                    return req.reject(

                        400,

                        "Duplicate Document ID: " +

                        sDocumentId

                    );

                }

                // =====================================
                // VALIDATE FILENAME
                // =====================================

                if (
                    !sFilename ||
                    sFilename.length > 255 ||
                    /[\x00-\x1F\x7F/\\]/.test(sFilename)
                ) {

                    return req.reject(
                        400,
                        "Invalid attachment filename."
                    );

                }

                // =====================================
                // VALIDATE MIME TYPE
                // =====================================

                if (!aAllowedTypes.includes(sMimeType)) {

                    return req.reject(

                        400,

                        "Unsupported file type: " +

                        sFilename

                    );

                }

                // =====================================
                // CONVERT BASE64 TO BINARY
                // =====================================

                const sPrefix =

                    "data:" + sMimeType + ";base64,";

                if (!sSource.startsWith(sPrefix)) {

                    return req.reject(

                        400,

                        "Invalid file content: " +

                        sFilename

                    );

                }

                const sBase64 = sSource.slice(

                    sPrefix.length

                );

                if (
                    !sBase64 ||
                    sBase64.length % 4 !== 0 ||
                    !/^[A-Za-z0-9+/]+={0,2}$/.test(sBase64)
                ) {

                    return req.reject(

                        400,

                        "Invalid Base64 content: " +

                        sFilename

                    );

                }

                if (
                    sBase64.length >
                    4 * Math.ceil(nMaxSize / 3)
                ) {

                    return req.reject(

                        400,

                        "File size exceeds allowed limit: " +

                        sFilename

                    );

                }

                const oBinaryContent = Buffer.from(

                    sBase64,

                    "base64"

                );

                if (
                    !oBinaryContent.length ||
                    oBinaryContent.length > nMaxSize ||
                    oBinaryContent.toString("base64") !== sBase64
                ) {

                    return req.reject(

                        400,

                        "Invalid file content or size: " +

                        sFilename

                    );

                }

                oDocumentIds.add(sDocumentId);

                // =====================================
                // PREPARE QPR DOCUMENT RECORD
                // =====================================

                aQPRDocuments.push({

                    InvoiceNo: InvoiceNo,

                    SalesClaim: SalesClaim,

                    QprNumber: sQprNumber,

                    ItemNum: sItemNo,

                    DocumentId: sDocumentId,

                    Filename: sFilename,

                    FileType: sFileType,

                    Mimetype: sMimeType,

                    Value: oBinaryContent,

                    Comments: ""

                });

            };

            // =========================================
            // PREPARE ALL IMAGES
            // =========================================

            for (const oImage of aImages) {

                prepareDocument(

                    oImage,

                    "IMAGE"

                );

            }

            // =========================================
            // PREPARE VIDEO
            // =========================================

            if (oVideo) {

                prepareDocument(

                    oVideo,

                    "VIDEO"

                );

            }

        }

        // =============================================
        // 13. INSERT INTO QPR HEADER
        // =============================================

        await tx.run(

            INSERT.into(QPRHeader)

                .entries(oQPRHeader)

        );

        // =============================================
        // 14. INSERT INTO QPR APPROVAL HEADER ITEMS
        // =============================================

        await tx.run(

            INSERT.into(QPRApprvHeaderItem)

                .entries(aQPRItems)

        );

        // =============================================
        // 15. INSERT INTO QPR DOCUMENTS
        // =============================================

        if (aQPRDocuments.length > 0) {

            await tx.run(

                INSERT.into(QPRDocument)

                    .entries(aQPRDocuments)

            );

        }

        // =============================================
        // 16. UPDATE EXISTING SAVED DRAFT
        // =============================================

        const oDraftKey = {

            Mail,

            InvoiceNo,

            SalesClaim

        };

        const oExistingDraft = await tx.run(

            SELECT.one.from(QPRRequestDraft)

                .where(oDraftKey)

                .forUpdate()

        );

        if (oExistingDraft) {

            let aDraftItems;

            try {

                aDraftItems = JSON.parse(

                    oExistingDraft.ItemData

                );

            } catch (error) {

                return req.reject(
                    500,
                    "Unable to read existing draft data."
                );

            }

            if (!Array.isArray(aDraftItems)) {

                return req.reject(
                    500,
                    "Invalid existing draft items."
                );

            }

            // Remove only the submitted line items.
            // Retain all other previously saved rows.

            const aRemainingDraftItems =

                aDraftItems.filter(

                    row => !oSelectedRowIds.has(row.RowId)

                );

            if (aRemainingDraftItems.length > 0) {

                await tx.run(

                    UPDATE(QPRRequestDraft)

                        .set({

                            ItemData: JSON.stringify(

                                aRemainingDraftItems

                            ),

                            ModifiedBy: Mail,

                            ModifiedAt: sNow

                        })

                        .where(oDraftKey)

                );

            } else {

                // All saved draft items were submitted.

                await tx.run(

                    DELETE.from(QPRRequestDraft)

                        .where(oDraftKey)

                );

            }

        }

        // =============================================
        // ASSIGN QPR TO STAGE 02 APPROVER
        // =============================================

        await createWorkflowTask(

            tx,

            req,

            oCommonData,

            "02"

        );

        console.log(
            "QPR moved to Stage 02:",
            sQprNumber
        );

        // =============================================
        // 17. RETURN SUBMISSION RESPONSE
        // =============================================

        return {

            success: true,

            message: "QPR submitted successfully.",

            QprNumber: sQprNumber,

            ProcessingCount: iProcessingCount,

            SubmittedItems: aQPRItems.length,

            SubmittedDocs: aQPRDocuments.length

        };



    });

    this.on("getMyPendingQPRs", async function (req) {

        const { Mail, Stage } = req.data;

        const tx = cds.tx(req);

        if (!Mail || !Stage) {

            return req.reject(
                400,
                "Email and Stage are required."
            );

        }

        const oStage = await tx.run(

            SELECT.one.from(QPRStageMaster).where({

                Stage,
                Active: true

            })

        );

        if (!oStage) {

            return req.reject(
                400,
                "Invalid workflow stage."
            );

        }

        // Validate approver role

        const oRole = await tx.run(

            SELECT.one.from(RoleAssignment).where({

                MailAddress: Mail,
                NewRole: oStage.RoleName

            })

        );

        if (!oRole) {

            return req.reject(
                403,
                "User is not authorized for this stage."
            );

        }

        // Fetch assigned pending tasks

        const aTasks = await tx.run(

            SELECT.from(QPRWorkflowTask).where({

                ApproverMail: Mail,
                Stage: Stage,
                TaskStatus: "PENDING"

            })

        );

        const aHeaders = [];

        const oProcessed = new Set();

        for (const oTask of aTasks) {

            const sKey = JSON.stringify([
                oTask.QprNumber,
                oTask.InvoiceNo,
                oTask.SalesClaim
            ]);

            if (oProcessed.has(sKey)) {
                continue;
            }

            const oHeader = await tx.run(

                SELECT.one.from(QPRHeader).where({

                    QprNumber: oTask.QprNumber,

                    InvoiceNo: oTask.InvoiceNo,

                    SalesClaim: oTask.SalesClaim,

                    CurrentStep: Stage,

                    OverallStat: "PENDING"

                })

            );

            if (oHeader) {

                aHeaders.push(oHeader);

                oProcessed.add(sKey);

            }

        }

        return aHeaders;

    });
});