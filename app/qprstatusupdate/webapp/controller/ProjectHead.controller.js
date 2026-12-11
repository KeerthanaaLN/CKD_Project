sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageToast",
    "sap/m/MessageBox",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/m/HBox",
    "sap/m/Image",
    "sap/m/Button",
    "sap/ui/core/HTML"
], function (
    Controller,
    JSONModel,
    MessageToast,
    MessageBox,
    Filter,
    FilterOperator,
    HBox,
    Image,
    Button,
    HTML
) {
    "use strict";

    // Stage 10 = QPR Approval manufacturing Quality Head (next stage after Logistics Stage 09)
    const STAGE = "10";
    const ROLE = "QPR Approval manufacturing Quality Head";
    const ROUTE_NAME = "RouteProjectHead";

    const eq = (key, value) => new Filter(key, FilterOperator.EQ, value);

    const identity = (r) =>
        JSON.stringify([r.QprNumber, r.InvoiceNo, r.SalesClaim]);

    return Controller.extend("ns.qprstatusupdate.controller.ProjectHead", {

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
                    QualityRemarks: "",
                    ProjectPartsRem: "",
                    LogisticsCostingRemarks: "",
                    attachmentCount: 0,
                    assemblerList: [],
                    qprList: [],
                    allRoleData: [],
                    lineItems: [],
                    approveEnabled: false,
                    rejectEnabled: false
                }),
                "viewModel"
            );

            // Load immediately when opened dynamically inside CKD appContainer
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
        // GET PENDING STAGE 10 QPRS (SUBMITTED FROM LOGISTICS)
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

                // Validate QPR Approval manufacturing Quality Head role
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

                // Fetch pending Stage 10 QPRs (forwarded from Logistics Stage 09)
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

                console.log("ProjectHead Pending QPRs (Stage 10):", rows);
                console.log("ProjectHead Assembler List:", assemblerList);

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
            this._aAllDocuments = [];

            model.setProperty("/lineItems", []);
            model.setProperty("/TotalFrtCostRe", "0.000");
            model.setProperty("/TotalMatCostRe", "0.000");
            model.setProperty("/TotalCostRe", "0.000");
            model.setProperty("/TotalFrtCostAs", "0.000");
            model.setProperty("/TotalMatCostAs", "0.000");
            model.setProperty("/TotalCostAs", "0.000");
            model.setProperty("/QualityRemarks", "");
            model.setProperty("/ProjectPartsRem", "");
            model.setProperty("/LogisticsCostingRemarks", "");
            model.setProperty("/attachmentCount", 0);
            model.setProperty("/remarks", "");
            model.setProperty("/approveEnabled", false);
            model.setProperty("/rejectEnabled", false);

            this.byId("lineItemTable3")?.removeSelections(true);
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
        // GO BUTTON -> LOAD STAGE 10 LINE ITEMS & DOCS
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

                // Read pending stage 10 line items
                const rows = await this._read("/QPRApprvHeaderItemSet", [
                    ...this._filters(row),
                    eq("CurrentStep", STAGE),
                    eq("OverallStat", "PENDING")
                ]);

                if (!rows.length) {
                    MessageToast.show("No pending items");
                    return;
                }

                // Populate cost summary & prior stage remarks
                const oFirst = rows[0];
                this._populateCostSummary({
                    TotalFrtCostRe: row.TotalFrtCostRe ?? oFirst.TotalFrtCostRe,
                    TotalMatCostRe: row.TotalMatCostRe ?? oFirst.TotalMatCostRe,
                    TotalFrtCostAs: row.TotalFrtCostAs ?? oFirst.TotalFrtCostAs,
                    TotalMatCostAs: row.TotalMatCostAs ?? oFirst.TotalMatCostAs
                });

                model.setProperty("/QualityRemarks", oFirst.QualityRemarks || "");
                model.setProperty("/ProjectPartsRem", oFirst.ProjectPartsRem || "");
                model.setProperty(
                    "/LogisticsCostingRemarks",
                    oFirst.LogisticsCostingRemarks || ""
                );

                // Load attachment metadata
                let documents = [];
                try {
                    documents = await this._read("/QPRDocumentSet", this._filters(row), {
                        $select:
                            "QprNumber,InvoiceNo,SalesClaim," +
                            "ItemNum,DocumentId,Filename," +
                            "Mimetype,FileType"
                    });
                    documents.forEach((doc) => {
                        doc.MediaURL = this._mediaURL(doc);
                    });
                } catch (e) {
                    documents = [];
                }

                this._aAllDocuments = documents;
                model.setProperty("/attachmentCount", documents.length);

                rows.forEach((item) => {
                    item.UpdCaseNumber = item.UpdCaseNumber || item.CaseNumber || "";
                    item.Images = documents.filter(
                        (doc) => String(doc.ItemNum).trim() === String(item.ItemNo).trim()
                    );
                });

                model.setSizeLimit(
                    Math.max(100, rows.length, model.getProperty("/allRoleData").length)
                );

                this._selectOnLoad = true;
                model.setProperty("/lineItems", rows);
                this._loadedKey = identity(row);

                this.byId("lineItemTable3").selectAll();
                model.setProperty("/approveEnabled", true);
                model.setProperty("/rejectEnabled", true);
            } catch (error) {
                this._clearDetails();
                MessageBox.error(error.message);
            } finally {
                view.setBusy(false);
            }
        },

        // =============================================
        // TABLE SELECTION
        // =============================================

        onTableUpdateFinished: function (event) {
            if (this._selectOnLoad && this._vm().getProperty("/lineItems").length) {
                event.getSource().selectAll();
                this._selectOnLoad = false;
            }
        },

        onSelectionChange: function (event) {
            this._vm().setProperty(
                "/approveEnabled",
                !!this._loadedKey && event.getSource().getSelectedItems().length > 0
            );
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
            if (!this._aAllDocuments || !this._aAllDocuments.length) {
                MessageToast.show("No attachments available");
                return;
            }
            this._openPreviewDialog(this._aAllDocuments);
        },

        // =============================================
        // PREPARE & SUBMIT APPROVAL / REJECTION PAYLOAD
        // =============================================

        _payload: function (decision) {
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

            const selectedItemNos = new Set(
                this.byId("lineItemTable3")
                    .getSelectedItems()
                    .map((i) => i.getBindingContext("viewModel").getObject().ItemNo)
            );

            if (decision === "APPROVE" && !selectedItemNos.size) {
                throw new Error("Select at least one item");
            }

            const items = rows.map((item) => ({
                ItemNo: item.ItemNo,
                Accepted: decision === "APPROVE" && selectedItemNos.has(item.ItemNo)
            }));

            return {
                Mail: this.loginEmail,
                QprNumber: row.QprNumber,
                InvoiceNo: row.InvoiceNo,
                SalesClaim: row.SalesClaim,
                Stage: STAGE,
                Decision: decision,
                Remarks: remarks,
                Items: items
            };
        },

        onSubmit: function () {
            this._confirm("APPROVE");
        },

        onReject: function () {
            this._confirm("REJECT");
        },

        _confirm: function (decision) {
            let payload;
            try {
                payload = this._payload(decision);
            } catch (error) {
                MessageBox.warning(error.message);
                return;
            }

            MessageBox.confirm(
                decision === "APPROVE"
                    ? "Approve selected items and forward to DCD Shipment Invoicing (Stage 11)?"
                    : "Reject all pending items?",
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
                console.log("ProjectHead processQPRApproval payload:", payload);
                const result = await this._action("processQPRApproval", payload);
                console.log("ProjectHead processQPRApproval response:", result);

                if (result?.success !== true) {
                    throw new Error(result?.message || "Processing failed");
                }

                this.resetScreen();
                MessageBox.success(
                    result.message ||
                        (payload.Decision === "APPROVE"
                            ? "QPR approved and moved to DCD Shipment Invoicing (Stage 11)."
                            : "QPR rejected."),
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
        // ODATA V4 MEDIA URL & ATTACHMENT PREVIEW
        // =============================================

        _mediaURL: function (document) {
            const literal = (value) =>
                "'" + encodeURIComponent(String(value).replace(/'/g, "''")) + "'";

            const keys = [
                "InvoiceNo",
                "SalesClaim",
                "QprNumber",
                "ItemNum",
                "DocumentId"
            ];

            return (
                "/odata/v4/ckdqpr/QPRDocumentSet(" +
                keys.map((key) => key + "=" + literal(document[key])).join(",") +
                ")/Value"
            );
        },

        _images: function (attachments) {
            return (attachments || []).filter((doc) =>
                String(doc.Mimetype || "").toLowerCase().startsWith("image/")
            );
        },

        _videos: function (attachments) {
            return (attachments || []).filter((doc) =>
                String(doc.Mimetype || "").toLowerCase().startsWith("video/")
            );
        },

        hasImage: function (attachments) {
            return this._images(attachments).length > 0;
        },

        getFirstImage: function (attachments) {
            return this._images(attachments)[0]?.MediaURL || "";
        },

        getImageCount: function (attachments) {
            const count = this._images(attachments).length;
            return count > 1 ? "+" + (count - 1) : "";
        },

        hasMultipleImages: function (attachments) {
            return this._images(attachments).length > 1;
        },

        hasVideo: function (attachments) {
            return this._videos(attachments).length > 0;
        },

        getVideoName: function (attachments) {
            return this._videos(attachments)[0]?.Filename || "";
        },

        _openPreviewDialog: function (documents) {
            this._aPreviewDocuments = documents;

            const dialog = this.byId("ProjectHeadImagePreviewDialog");
            dialog.destroyContent();

            documents.forEach((item) => {
                const box = new HBox({
                    alignItems: "Center",
                    justifyContent: "Center",
                    width: "100%"
                });

                if (this.hasImage([item])) {
                    box.addItem(
                        new Image({
                            src: item.MediaURL,
                            width: "450px",
                            densityAware: false
                        })
                    );
                } else if (this.hasVideo([item])) {
                    const video = document.createElement("video");
                    video.controls = true;
                    video.preload = "metadata";
                    video.style.width = "450px";
                    video.src = item.MediaURL;

                    box.addItem(new HTML({ content: video.outerHTML }));
                }

                box.addItem(
                    new Button({
                        icon: "sap-icon://download",
                        press: () => this._downloadFile(item)
                    })
                );

                dialog.addContent(box);
            });

            dialog.open();
        },

        onImagePreviewAll: function (event) {
            const documents =
                event.getSource().getBindingContext("viewModel")?.getObject().Images || [];

            if (!documents.length) {
                return;
            }
            this._openPreviewDialog(documents);
        },

        _downloadFile: async function (item) {
            try {
                const response = await fetch(item.MediaURL, {
                    credentials: "same-origin"
                });
                if (!response.ok) {
                    throw new Error("Download failed");
                }
                const blob = await response.blob();
                const url = URL.createObjectURL(blob);
                const link = document.createElement("a");
                link.href = url;
                link.download = item.Filename || "attachment";
                document.body.appendChild(link);
                link.click();
                link.remove();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            } catch (error) {
                MessageToast.show(error.message);
            }
        },

        onDownloadAll: async function () {
            for (const item of this._aPreviewDocuments || []) {
                await this._downloadFile(item);
            }
        },

        onClosePreview: function () {
            const dialog = this.byId("ProjectHeadImagePreviewDialog");
            dialog.close();
            dialog.destroyContent();
            this._aPreviewDocuments = [];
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