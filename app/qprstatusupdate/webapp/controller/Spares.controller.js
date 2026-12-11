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

    // Stage 07 = Spares Country Pricing (next stage after Finance Stage 06)
    const STAGE = "07";
    const ROLE = "Spares Country Pricing";
    const ROUTE_NAME = "RouteSpares";

    const eq = (key, value) => new Filter(key, FilterOperator.EQ, value);

    const identity = (r) =>
        JSON.stringify([r.QprNumber, r.InvoiceNo, r.SalesClaim]);

    return Controller.extend("ns.qprstatusupdate.controller.Spares", {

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
        // GET PENDING STAGE 07 QPRS (SUBMITTED FROM FINANCE)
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

                // Validate Spares Country Pricing role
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

                // Fetch pending Stage 07 QPRs (forwarded from Finance Stage 06)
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

                console.log("Spares Pending QPRs (Stage 07):", rows);
                console.log("Spares Assembler List:", assemblerList);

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
            model.setProperty("/remarks", "");
            model.setProperty("/submitEnabled", false);

            this.byId("sparesItemTable")?.removeSelections(true);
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
        // QPR CHANGE -> POPULATE INVOICE & SALES ORDER
        // =============================================

        onQPRChange: function (event) {
            this._clearDetails();

            const model = this._vm();
            model.setProperty("/selectedQPR", event.getSource().getSelectedKey());

            const row = this._selected();
            model.setProperty("/selectedInvoice", row?.InvoiceNo || "");
            model.setProperty("/selectedSO", row?.SalesClaim || "");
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
        // GO BUTTON -> LOAD STAGE 07 LINE ITEMS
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

                // Read pending stage 07 line items (includes Finance UnitCost)
                const rows = await this._read("/QPRApprvHeaderItemSet", [
                    ...this._filters(row),
                    eq("CurrentStep", STAGE),
                    eq("OverallStat", "PENDING")
                ]);

                if (!rows.length) {
                    MessageToast.show("No pending items");
                    return;
                }

                rows.forEach((item) => {
                    item.Currency = item.Currency || "INR";
                    item.CurrencySd = item.CurrencySd || "";
                    if (Number(item.UnitCostSd) === 0) {
                        item.UnitCostSd = "";
                    }
                });

                model.setSizeLimit(
                    Math.max(100, rows.length, model.getProperty("/allRoleData").length)
                );

                this._selectOnLoad = true;
                model.setProperty("/lineItems", rows);
                this._loadedKey = identity(row);

                this.byId("sparesItemTable").selectAll();
                model.setProperty("/submitEnabled", true);
            } catch (error) {
                this._clearDetails();
                MessageBox.error(error.message);
            } finally {
                view.setBusy(false);
            }
        },

        // =============================================
        // TABLE & SD COST VALIDATION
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

        onUnitCostSdChange: function (event) {
            const oInput = event.getSource();
            const sVal = oInput.getValue();
            const fVal = parseFloat(sVal);

            if (sVal !== "" && (Number.isNaN(fVal) || fVal < 0)) {
                oInput.setValueState("Error");
                oInput.setValueStateText("Enter a valid non-negative unit cost");
            } else if (sVal && sVal.trim() !== "") {
                oInput.setValueState("Warning");
                oInput.setValueStateText(
                    "Default currency INR is not taken. It is considered as currency by SD."
                );
            } else {
                oInput.setValueState("None");
                oInput.setValueStateText("");
            }
        },

        // =============================================
        // PREPARE & SUBMIT SPARES APPROVAL PAYLOAD
        // =============================================

        _payload: function () {
            const model = this._vm();
            const row = this._selected();
            const rows = model.getProperty("/lineItems");
            const remarks = model.getProperty("/remarks").trim();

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

            const selectedContexts = this.byId("sparesItemTable")
                .getSelectedItems()
                .map((i) => i.getBindingContext("viewModel").getObject());

            if (!selectedContexts.length) {
                throw new Error("Select at least one item");
            }

            let fMaterialCostRe = 0;
            let fMaterialCostAs = 0;
            const selectedMap = new Map();

            for (const item of selectedContexts) {
                const sSdCost = String(item.UnitCostSd ?? "").trim();
                const fSdCost = parseFloat(sSdCost);

                if (sSdCost !== "" && (Number.isNaN(fSdCost) || fSdCost < 0)) {
                    throw new Error(
                        "Enter a valid Cost Per Unit by SD for Part No: " + item.ModelCode
                    );
                }

                const fEffectiveUnitCost =
                    !Number.isNaN(fSdCost) && fSdCost > 0
                        ? fSdCost
                        : parseFloat(item.UnitCost) || 0;

                const fDispatchQty = parseFloat(item.DispatchQty) || 0;
                const fLineMaterialCost = fDispatchQty * fEffectiveUnitCost;
                const sOwnership = String(item.Ownership || "").trim().toLowerCase();

                if (sOwnership === "qpr responsible - re") {
                    fMaterialCostRe += fLineMaterialCost;
                } else if (sOwnership === "qpr responsible - assembler") {
                    fMaterialCostAs += fLineMaterialCost;
                }

                selectedMap.set(item.ItemNo, {
                    UnitCostSd: !Number.isNaN(fSdCost) && fSdCost > 0 ? fSdCost : 0,
                    CurrencySd: String(item.CurrencySd || "").trim()
                });
            }

            const items = rows.map((item) => {
                const bAccepted = selectedMap.has(item.ItemNo);
                const oCostData = selectedMap.get(item.ItemNo);

                return {
                    ItemNo: item.ItemNo,
                    Accepted: bAccepted,
                    UnitCost: Number(item.UnitCost) || 0,
                    UnitCostSd: bAccepted
                        ? oCostData.UnitCostSd
                        : Number(item.UnitCostSd) || 0,
                    CurrencySd: bAccepted
                        ? oCostData.CurrencySd
                        : String(item.CurrencySd || "").trim(),
                    TotalMatCostRe: Number(fMaterialCostRe.toFixed(3)),
                    TotalMatCostAs: Number(fMaterialCostAs.toFixed(3))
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
                "Submit Spares Country Pricing and forward to Project Team - Shipment Packing?",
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
                console.log("Spares processQPRApproval payload:", payload);
                const result = await this._action("processQPRApproval", payload);
                console.log("Spares processQPRApproval response:", result);

                if (result?.success !== true) {
                    throw new Error(result?.message || "Processing failed");
                }

                this.resetScreen();
                MessageBox.success(
                    result.message ||
                        "Spares Country Pricing submitted. QPR moved to Project Team - Shipment Packing (Stage 08).",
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