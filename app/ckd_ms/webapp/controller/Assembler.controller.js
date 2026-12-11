sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageToast",
    "sap/m/MessageBox",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator"
], function (
    Controller,
    JSONModel,
    MessageToast,
    MessageBox,
    Filter,
    FilterOperator
) {
    "use strict";

    // Stage 12 = Assembler Receipt Acknowledgement (final stage after LogisticsHead Stage 11)
    const STAGE = "12";
    const ROLE = "Assembler Receipt Acknowledgement";
    const ROUTE_NAME = "RouteAssembler";

    const eq = (key, value) => new Filter(key, FilterOperator.EQ, value);

    const identity = (r) =>
        JSON.stringify([r.QprNumber, r.InvoiceNo, r.SalesClaim]);

    return Controller.extend("ns.ckdms.controller.Assembler", {

        // =============================================
        // INITIALIZATION
        // =============================================

        onInit: function () {
            this.getView().setModel(
                new JSONModel({
                    email: "",
                    authorized: false,
                    remarks: "",
                    selectedAssemblerId: "",
                    selectedQPR: "",
                    selectedInvoice: "",
                    selectedSO: "",
                    TotalFrtCostRe: "0.000",
                    TotalMatCostRe: "0.000",
                    TotalCostRe: "0.000",
                    TotalFrtCostAs: "0.000",
                    TotalMatCostAs: "0.000",
                    TotalCostAs: "0.000",
                    attachmentCount: 0,
                    attachments: [],
                    assemblerList: [],
                    qprList: [],
                    allRoleData: [],
                    lineItems: [],
                    submitEnabled: false
                }),
                "viewModel"
            );

            // Load immediately when opened dynamically inside appContainer
            this._loadRoleData();

            const oRouter = this.getOwnerComponent().getRouter();
            const oRoute = oRouter && oRouter.getRoute(ROUTE_NAME);
            if (oRoute) {
                oRoute.attachPatternMatched(this._loadRoleData, this);
            }
        },

        _vm: function () {
            return this.getView().getModel("viewModel");
        },

        formatDate: function (sDate) {
            if (!sDate) {
                return "";
            }
            const oDate = new Date(sDate);
            if (isNaN(oDate.getTime())) {
                return String(sDate).slice(0, 10);
            }
            const dd = String(oDate.getUTCDate()).padStart(2, "0");
            const mm = String(oDate.getUTCMonth() + 1).padStart(2, "0");
            const yyyy = oDate.getUTCFullYear();
            return dd + "/" + mm + "/" + yyyy;
        },

        // =============================================
        // ODATA V4 READ
        // =============================================

        _read: async function (path, filters = [], parameters = {}) {
            const binding = this.getOwnerComponent()
                .getModel()
                .bindList(path, undefined, undefined, filters, {
                    ...parameters,
                    $$groupId: "$direct"
                });

            try {
                const rows = [];
                while (true) {
                    const contexts = await binding.requestContexts(rows.length, 100);
                    rows.push(...contexts.map((c) => c.getObject()));

                    if (
                        !contexts.length ||
                        (binding.isLengthFinal() && rows.length >= binding.getLength())
                    ) {
                        return rows;
                    }
                }
            } finally {
                binding.destroy();
            }
        },

        // =============================================
        // ODATA V4 ACTION
        // =============================================

        _action: async function (name, params) {
            const binding = this.getOwnerComponent()
                .getModel()
                .bindContext("/" + name + "(...)");

            try {
                Object.entries(params).forEach(([key, value]) => {
                    binding.setParameter(key, value);
                });

                await binding.execute("$direct");

                return binding.getBoundContext()?.getObject();
            } finally {
                binding.destroy();
            }
        },

        // =============================================
        // GET PENDING STAGE 12 QPRS (SUBMITTED FROM LOGISTICS HEAD)
        // =============================================

        _pending: async function () {
            const result = await this._action("getMyPendingQPRs", {
                Mail: this.loginEmail,
                Stage: STAGE
            });

            if (!Array.isArray(result?.value)) {
                throw new Error("Invalid pending QPR response");
            }

            return result.value.filter(
                (r) =>
                    r.CurrentStep === STAGE &&
                    r.OverallStat === "PENDING"
            );
        },

        // =============================================
        // LOAD USER ROLE, ASSEMBLER LIST & PENDING QPRS
        // =============================================

        _loadRoleData: async function () {
            const view = this.getView();
            const model = this._vm();

            if (view.getBusy()) {
                return;
            }

            this.resetScreen();

            model.setProperty("/authorized", false);
            model.setProperty("/allRoleData", []);
            model.setProperty("/assemblerList", []);

            view.setBusy(true);

            try {
                const oComponent = this.getOwnerComponent();
                this.loginEmail = oComponent.getLoggedInEmail
                    ? await oComponent.getLoggedInEmail()
                    : (oComponent.getModel("user")?.getProperty("/emailUsed") || "").trim();

                model.setProperty("/email", this.loginEmail);

                // Validate Assembler Receipt Acknowledgement role
                const allRoles = await this._read("/RoleAssignment", [
                    eq("NewRole", ROLE)
                ]);

                const roles = allRoles.filter(
                    (r) =>
                        r.MailAddress &&
                        r.MailAddress.trim().toLowerCase() === this.loginEmail.toLowerCase()
                );

                if (!roles.length) {
                    MessageBox.warning("You are not authorized for " + ROLE + ".");
                    return;
                }

                // Fetch pending Stage 12 QPRs (forwarded from LogisticsHead Stage 11)
                const rows = (await this._pending()).map((r) => ({
                    ...r,
                    SelectionKey: identity(r)
                }));

                model.setSizeLimit(Math.max(100, rows.length));
                model.setProperty("/allRoleData", rows);

                // Extract unique Assembler ID & Assembler Name list
                const assemblerList = Array.from(
                    new Map(
                        rows
                            .filter((r) => r.AssemblerId)
                            .map((r) => [
                                r.AssemblerId,
                                {
                                    AssemblerId: r.AssemblerId,
                                    AssemblerName: r.AssemblerName || ""
                                }
                            ])
                    ).values()
                );

                model.setProperty("/assemblerList", assemblerList);
                model.setProperty("/authorized", true);

                console.log("Assembler Pending QPRs (Stage 12):", rows);
                console.log("Assembler List:", assemblerList);

                if (!rows.length) {
                    MessageToast.show("No pending QPRs assigned to you.");
                }
            } catch (error) {
                MessageBox.error(error.message);
            } finally {
                view.setBusy(false);
            }
        },

        // =============================================
        // CLEAR & RESET HELPERS
        // =============================================

        _clearDetails: function () {
            const model = this._vm();

            this._loadedKey = null;
            this._selectOnLoad = false;

            model.setProperty("/lineItems", []);
            model.setProperty("/TotalFrtCostRe", "0.000");
            model.setProperty("/TotalMatCostRe", "0.000");
            model.setProperty("/TotalCostRe", "0.000");
            model.setProperty("/TotalFrtCostAs", "0.000");
            model.setProperty("/TotalMatCostAs", "0.000");
            model.setProperty("/TotalCostAs", "0.000");
            model.setProperty("/attachments", []);
            model.setProperty("/attachmentCount", 0);
            model.setProperty("/remarks", "");
            model.setProperty("/submitEnabled", false);

            this.byId("lineItemTable")?.removeSelections(true);
        },

        resetScreen: function () {
            const model = this._vm();

            this._clearDetails();

            [
                "selectedAssemblerId",
                "selectedQPR",
                "selectedInvoice",
                "selectedSO"
            ].forEach((key) => {
                model.setProperty("/" + key, "");
            });

            model.setProperty("/qprList", []);
        },

        // =============================================
        // ASSEMBLER CHANGE -> POPULATE QPR NUMBER LIST
        // =============================================

        onAssemblerChange: function (event) {
            const key = event.getSource().getSelectedKey();
            const model = this._vm();

            this.resetScreen();

            const valid = model
                .getProperty("/assemblerList")
                .some((r) => r.AssemblerId === key);

            model.setProperty("/selectedAssemblerId", valid ? key : "");

            if (!valid) {
                event.getSource().setValue("");
            }

            const qprList = valid
                ? model.getProperty("/allRoleData").filter((r) => r.AssemblerId === key)
                : [];

            model.setProperty("/qprList", qprList);
        },

        // =============================================
        // GET SELECTED QPR ROW
        // =============================================

        _selected: function () {
            const model = this._vm();
            return model
                .getProperty("/qprList")
                .find((r) => r.SelectionKey === model.getProperty("/selectedQPR"));
        },

        _populateCostSummary: function (oSource) {
            const model = this._vm();
            const fFrtRe = Number(oSource?.TotalFrtCostRe || 0);
            const fMatRe = Number(oSource?.TotalMatCostRe || 0);
            const fFrtAs = Number(oSource?.TotalFrtCostAs || 0);
            const fMatAs = Number(oSource?.TotalMatCostAs || 0);

            model.setProperty("/TotalFrtCostRe", fFrtRe.toFixed(3));
            model.setProperty("/TotalMatCostRe", fMatRe.toFixed(3));
            model.setProperty("/TotalCostRe", (fFrtRe + fMatRe).toFixed(3));
            model.setProperty("/TotalFrtCostAs", fFrtAs.toFixed(3));
            model.setProperty("/TotalMatCostAs", fMatAs.toFixed(3));
            model.setProperty("/TotalCostAs", (fFrtAs + fMatAs).toFixed(3));
        },

        // =============================================
        // QPR CHANGE -> POPULATE INVOICE, SO & COSTS
        // =============================================

        onQPRChange: function (event) {
            this._clearDetails();

            const model = this._vm();
            model.setProperty("/selectedQPR", event.getSource().getSelectedKey());

            const row = this._selected();
            model.setProperty("/selectedInvoice", row?.InvoiceNo || "");
            model.setProperty("/selectedSO", row?.SalesClaim || "");
            this._populateCostSummary(row);
        },

        // =============================================
        // COMPOSITE KEY FILTERS
        // =============================================

        _filters: function (row) {
            return [
                eq("QprNumber", row.QprNumber),
                eq("InvoiceNo", row.InvoiceNo),
                eq("SalesClaim", row.SalesClaim)
            ];
        },

        // =============================================
        // GO BUTTON -> LOAD STAGE 12 LINE ITEMS & DOCS
        // =============================================

        onGoPress: async function () {
            const view = this.getView();
            const model = this._vm();
            const row = this._selected();

            if (view.getBusy()) {
                return;
            }

            if (!model.getProperty("/authorized") || !row) {
                MessageToast.show("Select an authorized QPR");
                return;
            }

            this._clearDetails();
            view.setBusy(true);

            try {
                // Revalidate assigned workflow task
                const pending = await this._pending();
                const assigned = pending.some((p) => identity(p) === identity(row));

                if (!assigned) {
                    throw new Error("QPR is no longer assigned to you");
                }

                // Read pending stage 12 line items
                const rows = await this._read("/QPRApprvHeaderItemSet", [
                    ...this._filters(row),
                    eq("CurrentStep", STAGE),
                    eq("OverallStat", "PENDING")
                ]);

                if (!rows.length) {
                    MessageToast.show("No pending items");
                    return;
                }

                const oFirst = rows[0];
                this._populateCostSummary({
                    TotalFrtCostRe: row.TotalFrtCostRe ?? oFirst.TotalFrtCostRe,
                    TotalMatCostRe: row.TotalMatCostRe ?? oFirst.TotalMatCostRe,
                    TotalFrtCostAs: row.TotalFrtCostAs ?? oFirst.TotalFrtCostAs,
                    TotalMatCostAs: row.TotalMatCostAs ?? oFirst.TotalMatCostAs
                });

                // Load existing attachment count
                let aDocs = [];
                try {
                    const docs = await this._read("/QPRDocumentSet", this._filters(row), {
                        $select: "DocumentId,Filename"
                    });
                    aDocs = docs.map((d) => ({ name: d.Filename || d.DocumentId }));
                } catch (e) {
                    aDocs = [];
                }
                model.setProperty("/attachments", aDocs);
                model.setProperty("/attachmentCount", aDocs.length);

                rows.forEach((item) => {
                    const fDisp = Number(item.DispatchQty || item.ApprvdQty || 0);
                    const fAck = Number(item.AcknldgQty || 0);
                    item.UpdCaseNumber = item.UpdCaseNumber || item.CaseNumber || "";
                    item.AcknldgQty = fAck > 0 ? fAck : fDisp;
                    item.AckQtyState = "None";
                    item.AckQtyStateText = "";
                });

                model.setSizeLimit(
                    Math.max(100, rows.length, model.getProperty("/allRoleData").length)
                );

                this._selectOnLoad = true;
                model.setProperty("/lineItems", rows);
                this._loadedKey = identity(row);

                this.byId("lineItemTable").selectAll();
                model.setProperty("/submitEnabled", true);
            } catch (error) {
                this._clearDetails();
                MessageBox.error(error.message);
            } finally {
                view.setBusy(false);
            }
        },

        // =============================================
        // TABLE & ACKNOWLEDGED QUANTITY VALIDATION
        // =============================================

        onTableUpdateFinished: function (event) {
            if (this._selectOnLoad && this._vm().getProperty("/lineItems").length) {
                event.getSource().selectAll();
                this._selectOnLoad = false;
            }
        },

        onSelectionChange: function (event) {
            this._vm().setProperty(
                "/submitEnabled",
                !!this._loadedKey && event.getSource().getSelectedItems().length > 0
            );
        },

        onAckQtyChange: function (event) {
            const oInput = event.getSource();
            const oCtx = oInput.getBindingContext("viewModel");
            if (!oCtx) {
                return;
            }
            const oRow = oCtx.getObject();
            const fAck = parseFloat(oInput.getValue());
            const fMax = Number(oRow.DispatchQty || oRow.ApprvdQty || 0);

            if (Number.isNaN(fAck) || fAck < 0 || fAck > fMax) {
                this._vm().setProperty(oCtx.getPath() + "/AckQtyState", "Error");
                this._vm().setProperty(
                    oCtx.getPath() + "/AckQtyStateText",
                    "Acknowledged Quantity must be between 0 and " + fMax
                );
            } else {
                this._vm().setProperty(oCtx.getPath() + "/AckQtyState", "None");
                this._vm().setProperty(oCtx.getPath() + "/AckQtyStateText", "");
            }
        },

        onCaseNumberDetailsPress: function (event) {
            const oRow = event.getSource().getBindingContext("viewModel")?.getObject();
            if (!oRow) {
                return;
            }
            MessageBox.information(
                "Case Number: " + (oRow.UpdCaseNumber || oRow.CaseNumber || "-") +
                "\nPart No: " + (oRow.ModelCode || "-") +
                "\nDispatched Qty: " + (oRow.DispatchQty ?? 0),
                { title: "Case Number Details" }
            );
        },

        onViewAttachments: function () {
            const aFiles = this._vm().getProperty("/attachments") || [];
            const sNames = aFiles.map((f) => f.name).join("\n");
            MessageBox.information(sNames || "No attachments available", {
                title: "Attachments"
            });
        },

        // =============================================
        // PREPARE & SUBMIT ACKNOWLEDGEMENT PAYLOAD
        // =============================================

        _payload: function () {
            const model = this._vm();
            const row = this._selected();
            const rows = model.getProperty("/lineItems");
            const remarks = (model.getProperty("/remarks") || "").trim();

            if (
                !model.getProperty("/authorized") ||
                !row ||
                this._loadedKey !== identity(row) ||
                !rows.length
            ) {
                throw new Error("Load an assigned QPR first");
            }

            if (!remarks || remarks.length > 200) {
                throw new Error("Enter remarks (maximum 200 characters)");
            }

            const selectedContexts = this.byId("lineItemTable")
                .getSelectedItems()
                .map((i) => i.getBindingContext("viewModel").getObject());

            if (!selectedContexts.length) {
                throw new Error("Select at least one item");
            }

            const selectedMap = new Map();
            for (const item of selectedContexts) {
                const fAck = parseFloat(item.AcknldgQty);
                const fMax = Number(item.DispatchQty || item.ApprvdQty || 0);

                if (Number.isNaN(fAck) || fAck < 0 || fAck > fMax) {
                    throw new Error(
                        "Invalid Acknowledged Quantity for Part No: " + item.ModelCode
                    );
                }
                selectedMap.set(item.ItemNo, fAck);
            }

            const items = rows.map((item) => {
                const bAccepted = selectedMap.has(item.ItemNo);
                return {
                    ItemNo: item.ItemNo,
                    Accepted: bAccepted,
                    AcknldgQty: bAccepted
                        ? selectedMap.get(item.ItemNo)
                        : Number(item.AcknldgQty) || 0
                };
            });

            return {
                Mail: this.loginEmail,
                QprNumber: row.QprNumber,
                InvoiceNo: row.InvoiceNo,
                SalesClaim: row.SalesClaim,
                Stage: STAGE,
                Decision: "APPROVE",
                Remarks: remarks,
                Items: items
            };
        },

        onSubmit: function () {
            this._confirm();
        },

        _confirm: function () {
            let payload;
            try {
                payload = this._payload();
            } catch (error) {
                MessageBox.warning(error.message);
                return;
            }

            MessageBox.confirm(
                "Confirm Assembler Receipt Acknowledgement and complete this QPR?",
                {
                    onClose: (action) => {
                        if (action === MessageBox.Action.OK) {
                            this._process(payload);
                        }
                    }
                }
            );
        },

        _process: async function (payload) {
            const view = this.getView();
            if (view.getBusy()) {
                return;
            }
            view.setBusy(true);

            try {
                console.log("Assembler processQPRApproval payload:", payload);
                const result = await this._action("processQPRApproval", payload);
                console.log("Assembler processQPRApproval response:", result);

                if (result?.success !== true) {
                    throw new Error(result?.message || "Processing failed");
                }

                this.resetScreen();
                MessageBox.success(
                    result.message || "Assembler Receipt Acknowledgement completed.",
                    {
                        onClose: () => this._loadRoleData()
                    }
                );
            } catch (error) {
                MessageBox.error(error.message);
            } finally {
                view.setBusy(false);
            }
        },

        // =============================================
        // REFRESH & BACK NAVIGATION
        // =============================================

        onRefresh: function () {
            this._loadRoleData();
        },

        onBack: function () {
            const oParent = this.getView().getParent();
            if (oParent && oParent.getId().endsWith("appContainer")) {
                oParent.setVisible(false);
                const oLanding = oParent.getParent().byId("landingSection");
                if (oLanding) {
                    oLanding.setVisible(true);
                }
                return;
            }

            this.getOwnerComponent()
                .getRouter()
                .navTo("Routeapprover_main", {}, true);
        },

        onExit: function () {
            const oRouter = this.getOwnerComponent().getRouter();
            const oRoute = oRouter && oRouter.getRoute(ROUTE_NAME);
            if (oRoute) {
                oRoute.detachPatternMatched(this._loadRoleData, this);
            }
        }
    });
});