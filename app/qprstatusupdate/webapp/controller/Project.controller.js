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

    // Stage 08 = Project Team - Shipment Packing (next stage after Spares Stage 07)
    const STAGE = "08";
    const ROLE = "Project Team - Shipment Packing";
    const ROUTE_NAME = "RouteProject";

    const eq = (key, value) => new Filter(key, FilterOperator.EQ, value);

    const identity = (r) =>
        JSON.stringify([r.QprNumber, r.InvoiceNo, r.SalesClaim]);

    return Controller.extend("ns.qprstatusupdate.controller.Project", {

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
                    selectedTransport: "",
                    TotalMatCostRe: "0.000",
                    TotalMatCostAs: "0.000",
                    modeOfTransportList: [
                        { key: "SEA", text: "SEA" },
                        { key: "AIR", text: "AIR" },
                        { key: "ROAD", text: "ROAD" }
                    ],
                    assemblerList: [],
                    qprList: [],
                    allRoleData: [],
                    lineItems: [],
                    dimensionItems: [],
                    activeParts: [],
                    attachments: [],
                    dimensionCreateEnabled: true,
                    dimensionEditEnabled: false,
                    dimensionSaveEnabled: false,
                    dimensionDeleteEnabled: false,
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
        // GET PENDING STAGE 08 QPRS (SUBMITTED FROM SPARES)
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

                // Validate Project Team - Shipment Packing role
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

                // Fetch pending Stage 08 QPRs (forwarded from Spares Stage 07)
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

                console.log("Project Pending QPRs (Stage 08):", rows);
                console.log("Project Assembler List:", assemblerList);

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
            model.setProperty("/dimensionItems", []);
            model.setProperty("/attachments", []);
            model.setProperty("/selectedTransport", "");
            model.setProperty("/TotalMatCostRe", "0.000");
            model.setProperty("/TotalMatCostAs", "0.000");
            model.setProperty("/remarks", "");
            model.setProperty("/submitEnabled", false);
            model.setProperty("/dimensionEditEnabled", false);
            model.setProperty("/dimensionSaveEnabled", false);
            model.setProperty("/dimensionDeleteEnabled", false);

            this.byId("projectItemTable1")?.removeSelections(true);
            this.byId("dimensionTable")?.removeSelections(true);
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
        // QPR CHANGE -> POPULATE INVOICE, SALES ORDER & COSTS
        // =============================================

        onQPRChange: function (event) {
            this._clearDetails();

            const model = this._vm();
            model.setProperty("/selectedQPR", event.getSource().getSelectedKey());

            const row = this._selected();
            model.setProperty("/selectedInvoice", row?.InvoiceNo || "");
            model.setProperty("/selectedSO", row?.SalesClaim || "");
            model.setProperty("/selectedTransport", row?.ModeOfTrnsprt || "");
            model.setProperty(
                "/TotalMatCostRe",
                Number(row?.TotalMatCostRe || 0).toFixed(3)
            );
            model.setProperty(
                "/TotalMatCostAs",
                Number(row?.TotalMatCostAs || 0).toFixed(3)
            );
        },

        onTransportChange: function (event) {
            const sVal = (event.getSource().getValue() || "").trim();
            this._vm().setProperty("/selectedTransport", sVal);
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
        // GO BUTTON -> LOAD STAGE 08 LINE ITEMS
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

                // Read pending stage 08 line items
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
                    "/selectedTransport",
                    row.ModeOfTrnsprt || rows[0].ModeOfTrnsprt || ""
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
                    const fWeightEa = parseFloat(item.WeightEa) || 0;
                    const fDispatchQty = parseFloat(item.DispatchQty) || 0;
                    item.WeightEa = fWeightEa || "";
                    item.TotalWeight =
                        parseFloat(item.TotalWeight) ||
                        Number((fWeightEa * fDispatchQty).toFixed(4)) ||
                        0;
                });

                model.setSizeLimit(
                    Math.max(100, rows.length, model.getProperty("/allRoleData").length)
                );

                this._selectOnLoad = true;
                model.setProperty("/lineItems", rows);
                this._loadedKey = identity(row);

                this.byId("projectItemTable1").selectAll();
                model.setProperty("/submitEnabled", true);
            } catch (error) {
                this._clearDetails();
                MessageBox.error(error.message);
            } finally {
                view.setBusy(false);
            }
        },

        // =============================================
        // DIMENSION DETAILS CRUD & CALCULATION
        // =============================================

        _recalcVolumetric: function (oItem) {
            const fL = parseFloat(oItem.Length) || 0;
            const fB = parseFloat(oItem.Breadth) || 0;
            const fH = parseFloat(oItem.Height) || 0;
            // Standard volumetric factor in kg (cm^3 / 5000)
            oItem.VolumetricDimension = Number(((fL * fB * fH) / 5000).toFixed(3));
        },

        onDimensionSizeChange: function (event) {
            const oInput = event.getSource();
            const oCtx = oInput.getBindingContext("viewModel");
            if (!oCtx) {
                return;
            }
            const oItem = oCtx.getObject();
            this._recalcVolumetric(oItem);
            this._vm().setProperty(oCtx.getPath(), Object.assign({}, oItem));
        },

        onCreateDimensionRow: function () {
            const model = this._vm();
            const aItems = model.getProperty("/dimensionItems") || [];
            aItems.push({
                NewCaseNumber: "",
                UnitOfMeasure: "cm",
                Length: "",
                Breadth: "",
                Height: "",
                VolumetricDimension: 0,
                GrossWeight: "",
                isEditing: true
            });
            model.setProperty("/dimensionItems", aItems);
            model.setProperty("/dimensionSaveEnabled", true);
        },

        onEditSelectedDimensionRow: function () {
            const oTable = this.byId("dimensionTable");
            const aSelected = oTable.getSelectedContexts("viewModel");
            if (!aSelected.length) {
                return;
            }
            const model = this._vm();
            aSelected.forEach((oCtx) => {
                model.setProperty(oCtx.getPath() + "/isEditing", true);
            });
            model.setProperty("/dimensionSaveEnabled", true);
        },

        onSaveSelectedDimensionRow: function () {
            const model = this._vm();
            const aItems = (model.getProperty("/dimensionItems") || []).map((oItem) => {
                this._recalcVolumetric(oItem);
                return Object.assign({}, oItem, { isEditing: false });
            });
            model.setProperty("/dimensionItems", aItems);
            model.setProperty("/dimensionSaveEnabled", false);
        },

        onCancelDimensionRow: function (event) {
            const oCtx = event.getSource().getBindingContext("viewModel");
            if (!oCtx) {
                return;
            }
            this._vm().setProperty(oCtx.getPath() + "/isEditing", false);
        },

        onDeleteDimensionRows: function () {
            const oTable = this.byId("dimensionTable");
            const aSelectedPaths = new Set(
                oTable.getSelectedContexts("viewModel").map((c) => c.getPath())
            );
            const model = this._vm();
            const aRemaining = (model.getProperty("/dimensionItems") || []).filter(
                (_, idx) => !aSelectedPaths.has("/dimensionItems/" + idx)
            );
            model.setProperty("/dimensionItems", aRemaining);
            oTable.removeSelections(true);
            this.onDimensionSelectionChange();
        },

        onDimensionSelectionChange: function () {
            const oTable = this.byId("dimensionTable");
            const iSelected = oTable ? oTable.getSelectedItems().length : 0;
            const model = this._vm();
            model.setProperty("/dimensionEditEnabled", iSelected > 0);
            model.setProperty("/dimensionDeleteEnabled", iSelected > 0);
        },

        // =============================================
        // LINE ITEMS & WEIGHT HELPERS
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

        onWeightChange: function (event) {
            const oInput = event.getSource();
            const oCtx = oInput.getBindingContext("viewModel");
            if (!oCtx) {
                return;
            }
            const oRow = oCtx.getObject();
            const fWeightEa = parseFloat(oRow.WeightEa) || 0;
            const fDispatchQty = parseFloat(oRow.DispatchQty) || 0;
            const fTotalWeight = Number((fWeightEa * fDispatchQty).toFixed(4));

            this._vm().setProperty(oCtx.getPath() + "/TotalWeight", fTotalWeight);
        },

        onPartValueHelp: async function (event) {
            const oCtx = event.getSource().getBindingContext("viewModel");
            const model = this._vm();
            const view = this.getView();

            if (view.getBusy() || !oCtx) {
                return;
            }

            this._oSelectedPartRowContext = oCtx;
            model.setProperty("/activeParts", []);

            const sPlant = oCtx.getObject().Plant;
            if (!sPlant) {
                MessageToast.show("Plant is missing");
                return;
            }

            view.setBusy(true);
            try {
                const parts = await this._read("/ActivePartSet", [
                    eq("Plant", sPlant)
                ]);
                model.setSizeLimit(
                    Math.max(100, parts.length, model.getProperty("/lineItems").length)
                );
                model.setProperty("/activeParts", parts);
                const oDialog = this.byId("projectActivePartDialog");
                oDialog.getBinding("items").filter([]);
                oDialog.open();
            } catch (error) {
                MessageBox.error(error.message);
            } finally {
                view.setBusy(false);
            }
        },

        onPartSearch: function (event) {
            const sVal = (event.getParameter("value") || "").trim();
            event.getSource().getBinding("items").filter(
                sVal
                    ? [
                        new Filter({
                            filters: [
                                new Filter("Material", FilterOperator.Contains, sVal),
                                new Filter("MaterialDesc", FilterOperator.Contains, sVal)
                            ],
                            and: false
                        })
                    ]
                    : []
            );
        },

        onPartConfirm: function (event) {
            const oSelected = event.getParameter("selectedItem");
            const oCtx = this._oSelectedPartRowContext;
            if (oSelected && oCtx) {
                const oPart = oSelected.getBindingContext("viewModel").getObject();
                const model = this._vm();
                model.setProperty(oCtx.getPath() + "/ModelCode", oPart.Material);
                model.setProperty(oCtx.getPath() + "/ModelDesc", oPart.MaterialDesc || "");
            }
            this._oSelectedPartRowContext = null;
        },

        onPartCancel: function () {
            this._oSelectedPartRowContext = null;
        },

        onAttachmentUpload: function (event) {
            const aFiles = Array.from(event.getParameter("files") || []);
            const model = this._vm();
            const aExisting = model.getProperty("/attachments") || [];
            aFiles.forEach((oFile) => {
                aExisting.push({
                    name: oFile.name,
                    size: oFile.size,
                    type: oFile.type
                });
            });
            model.setProperty("/attachments", aExisting);
            if (aFiles.length) {
                MessageToast.show(aFiles.length + " attachment(s) added");
            }
        },

        onViewAttachments: function () {
            const aFiles = this._vm().getProperty("/attachments") || [];
            const sNames = aFiles.map((f) => f.name).join("\n");
            MessageBox.information(sNames || "No attachments added", {
                title: "Uploaded Attachments"
            });
        },

        // =============================================
        // PREPARE & SUBMIT PROJECT APPROVAL PAYLOAD
        // =============================================

        _payload: function () {
            const model = this._vm();
            const row = this._selected();
            const rows = model.getProperty("/lineItems");
            const remarks = (model.getProperty("/remarks") || "").trim();
            const transport = (model.getProperty("/selectedTransport") || "").trim();

            if (
                !model.getProperty("/authorized") ||
                !row ||
                this._loadedKey !== identity(row) ||
                !rows.length
            ) {
                throw new Error("Load an assigned QPR first");
            }

            if (!transport) {
                throw new Error("Select or enter Mode Of Transport");
            }

            if (!remarks || remarks.length > 200) {
                throw new Error("Enter remarks (maximum 200 characters)");
            }

            const selectedContexts = this.byId("projectItemTable1")
                .getSelectedItems()
                .map((i) => i.getBindingContext("viewModel").getObject());

            if (!selectedContexts.length) {
                throw new Error("Select at least one item");
            }

            const selectedMap = new Map();
            for (const item of selectedContexts) {
                const fWeightEa = parseFloat(item.WeightEa);
                if (Number.isNaN(fWeightEa) || fWeightEa < 0) {
                    throw new Error(
                        "Enter a valid Net Weight for Part No: " + item.ModelCode
                    );
                }
                const fDispatchQty = parseFloat(item.DispatchQty) || 0;
                selectedMap.set(item.ItemNo, {
                    ModelCode: String(item.ModelCode || "").trim(),
                    ModelDesc: String(item.ModelDesc || "").trim(),
                    WeightEa: fWeightEa,
                    TotalWeight: Number((fWeightEa * fDispatchQty).toFixed(4))
                });
            }

            const items = rows.map((item) => {
                const bAccepted = selectedMap.has(item.ItemNo);
                const oData = selectedMap.get(item.ItemNo);
                const fDispatchQty = parseFloat(item.DispatchQty) || 0;
                const fWeightEa = bAccepted ? oData.WeightEa : Number(item.WeightEa) || 0;

                return {
                    ItemNo: item.ItemNo,
                    Accepted: bAccepted,
                    ModelCode: bAccepted
                        ? oData.ModelCode
                        : String(item.ModelCode || "").trim(),
                    ModelDesc: bAccepted
                        ? oData.ModelDesc
                        : String(item.ModelDesc || "").trim(),
                    WeightEa: fWeightEa,
                    TotalWeight: bAccepted
                        ? oData.TotalWeight
                        : Number((fWeightEa * fDispatchQty).toFixed(4))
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
                "Submit Project Team - Shipment Packing and forward to DCD Transport Cost (Stage 09)?",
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
                console.log("Project processQPRApproval payload:", payload);
                const result = await this._action("processQPRApproval", payload);
                console.log("Project processQPRApproval response:", result);

                if (result?.success !== true) {
                    throw new Error(result?.message || "Processing failed");
                }

                this.resetScreen();
                MessageBox.success(
                    result.message ||
                        "Project Team - Shipment Packing submitted. QPR moved to DCD Transport Cost (Stage 09).",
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