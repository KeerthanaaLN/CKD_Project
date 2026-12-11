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

    // Stage 09 = DCD Transport Cost (next stage after Project Stage 08)
    const STAGE = "09";
    const ROLE = "DCD Transport Cost";
    const ROUTE_NAME = "RouteLogistics";

    const eq = (key, value) => new Filter(key, FilterOperator.EQ, value);

    const identity = (r) =>
        JSON.stringify([r.QprNumber, r.InvoiceNo, r.SalesClaim]);

    return Controller.extend("ns.qprstatusupdate.controller.Logistics", {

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
                    ModeOfTrnsprt: "",
                    TotalFrtCostRe: "0.000",
                    TotalFrtCostAs: "0.000",
                    TotalMatCostRe: "0.000",
                    TotalMatCostAs: "0.000",
                    freightEnabled: true,
                    attachmentCount: 0,
                    assemblerList: [],
                    qprList: [],
                    allRoleData: [],
                    lineItems: [],
                    submitEnabled: false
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
        // GET PENDING STAGE 09 QPRS (SUBMITTED FROM PROJECT)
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

                // Validate DCD Transport Cost role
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

                // Fetch pending Stage 09 QPRs (forwarded from Project Stage 08)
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

                console.log("Logistics Pending QPRs (Stage 09):", rows);
                console.log("Logistics Assembler List:", assemblerList);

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
            model.setProperty("/ModeOfTrnsprt", "");
            model.setProperty("/TotalFrtCostRe", "0.000");
            model.setProperty("/TotalFrtCostAs", "0.000");
            model.setProperty("/TotalMatCostRe", "0.000");
            model.setProperty("/TotalMatCostAs", "0.000");
            model.setProperty("/attachmentCount", 0);
            model.setProperty("/remarks", "");
            model.setProperty("/submitEnabled", false);

            this.byId("logisticsItemTable")?.removeSelections(true);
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
            model.setProperty("/ModeOfTrnsprt", row?.ModeOfTrnsprt || "");
            model.setProperty(
                "/TotalFrtCostRe",
                Number(row?.TotalFrtCostRe || 0).toFixed(3)
            );
            model.setProperty(
                "/TotalFrtCostAs",
                Number(row?.TotalFrtCostAs || 0).toFixed(3)
            );
            model.setProperty(
                "/TotalMatCostRe",
                Number(row?.TotalMatCostRe || 0).toFixed(3)
            );
            model.setProperty(
                "/TotalMatCostAs",
                Number(row?.TotalMatCostAs || 0).toFixed(3)
            );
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
        // GO BUTTON -> LOAD STAGE 09 LINE ITEMS & DOCS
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

                // Read pending stage 09 line items
                const rows = await this._read("/QPRApprvHeaderItemSet", [
                    ...this._filters(row),
                    eq("CurrentStep", STAGE),
                    eq("OverallStat", "PENDING")
                ]);

                if (!rows.length) {
                    MessageToast.show("No pending items");
                    return;
                }

                model.setProperty(
                    "/ModeOfTrnsprt",
                    row.ModeOfTrnsprt || rows[0].ModeOfTrnsprt || ""
                );
                model.setProperty(
                    "/TotalFrtCostRe",
                    Number(row.TotalFrtCostRe ?? rows[0].TotalFrtCostRe ?? 0).toFixed(3)
                );
                model.setProperty(
                    "/TotalFrtCostAs",
                    Number(row.TotalFrtCostAs ?? rows[0].TotalFrtCostAs ?? 0).toFixed(3)
                );
                model.setProperty(
                    "/TotalMatCostRe",
                    Number(row.TotalMatCostRe ?? rows[0].TotalMatCostRe ?? 0).toFixed(3)
                );
                model.setProperty(
                    "/TotalMatCostAs",
                    Number(row.TotalMatCostAs ?? rows[0].TotalMatCostAs ?? 0).toFixed(3)
                );

                rows.forEach((item) => {
                    item.Currency = item.Currency || "INR";
                    item.UpdCaseNumber = item.UpdCaseNumber || item.CaseNumber || "";
                    item.DispatchPlant = item.DispatchPlant || item.Plant || "";
                    item.DispatchPlantState = "None";
                    item.DispatchPlantStateText = "";
                });

                // Optional attachment count lookup
                try {
                    const docs = await this._read("/QPRDocumentSet", this._filters(row), {
                        $select: "DocumentId"
                    });
                    model.setProperty("/attachmentCount", docs.length);
                } catch (e) {
                    model.setProperty("/attachmentCount", 0);
                }

                model.setSizeLimit(
                    Math.max(100, rows.length, model.getProperty("/allRoleData").length)
                );

                this._selectOnLoad = true;
                model.setProperty("/lineItems", rows);
                this._loadedKey = identity(row);

                this.byId("logisticsItemTable").selectAll();
                model.setProperty("/submitEnabled", true);
            } catch (error) {
                this._clearDetails();
                MessageBox.error(error.message);
            } finally {
                view.setBusy(false);
            }
        },

        // =============================================
        // TABLE & FIELD VALIDATION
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

        onFreightCostChange: function (event) {
            const oInput = event.getSource();
            const sVal = String(oInput.getValue() ?? "").trim();
            const fVal = parseFloat(sVal);

            if (sVal !== "" && (Number.isNaN(fVal) || fVal < 0)) {
                oInput.setValueState("Error");
                oInput.setValueStateText("Enter a valid non-negative freight cost");
            } else {
                oInput.setValueState("None");
                oInput.setValueStateText("");
            }
        },

        onDispatchPlantChange: function (event) {
            const oInput = event.getSource();
            const oCtx = oInput.getBindingContext("viewModel");
            const sVal = String(oInput.getValue() ?? "").trim();

            if (!oCtx) {
                return;
            }

            const bValid = /^[A-Za-z0-9]{1,4}$/.test(sVal);
            this._vm().setProperty(oCtx.getPath() + "/DispatchPlant", sVal);
            this._vm().setProperty(
                oCtx.getPath() + "/DispatchPlantState",
                bValid ? "None" : "Error"
            );
            this._vm().setProperty(
                oCtx.getPath() + "/DispatchPlantStateText",
                bValid ? "" : "Enter Dispatch Plant (max 4 characters)"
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
                "\nTotal Weight (KG): " + (oRow.TotalWeight ?? 0),
                { title: "Case Dimension Details" }
            );
        },

        onViewAttachments: function () {
            MessageToast.show(
                "Attachments count: " + (this._vm().getProperty("/attachmentCount") || 0)
            );
        },

        // =============================================
        // PREPARE & SUBMIT LOGISTICS APPROVAL PAYLOAD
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

            const fFrtRe = parseFloat(model.getProperty("/TotalFrtCostRe"));
            const fFrtAs = parseFloat(model.getProperty("/TotalFrtCostAs"));

            if (Number.isNaN(fFrtRe) || fFrtRe < 0) {
                throw new Error("Enter a valid Freight Cost - RE");
            }
            if (Number.isNaN(fFrtAs) || fFrtAs < 0) {
                throw new Error("Enter a valid Freight Cost - Assembler");
            }

            const selectedContexts = this.byId("logisticsItemTable")
                .getSelectedItems()
                .map((i) => i.getBindingContext("viewModel").getObject());

            if (!selectedContexts.length) {
                throw new Error("Select at least one item");
            }

            const selectedMap = new Map();
            for (const item of selectedContexts) {
                const sPlant = String(item.DispatchPlant || "").trim();
                if (!sPlant || sPlant.length > 4) {
                    throw new Error(
                        "Enter Dispatch Plant for Part No: " + item.ModelCode
                    );
                }
                selectedMap.set(item.ItemNo, {
                    DispatchPlant: sPlant
                });
            }

            const items = rows.map((item) => {
                const bAccepted = selectedMap.has(item.ItemNo);
                const oData = selectedMap.get(item.ItemNo);

                return {
                    ItemNo: item.ItemNo,
                    Accepted: bAccepted,
                    DispatchPlant: bAccepted
                        ? oData.DispatchPlant
                        : String(item.DispatchPlant || "").trim()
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
                "Submit DCD Transport Cost and forward to QPR Approval manufacturing Quality Head (Stage 10)?",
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
                console.log("Logistics processQPRApproval payload:", payload);
                const result = await this._action("processQPRApproval", payload);
                console.log("Logistics processQPRApproval response:", result);

                if (result?.success !== true) {
                    throw new Error(result?.message || "Processing failed");
                }

                this.resetScreen();
                MessageBox.success(
                    result.message ||
                        "DCD Transport Cost submitted. QPR moved to Stage 10.",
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