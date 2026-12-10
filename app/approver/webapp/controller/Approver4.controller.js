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

    const STAGE = "05";
    const ROLE = "Project Team - Parts Details";

    const eq = (key, value) =>
        new Filter(key, FilterOperator.EQ, value);

    const identity = r => JSON.stringify([
        r.QprNumber,
        r.InvoiceNo,
        r.SalesClaim
    ]);

    return Controller.extend("ns.approver.controller.Approver4", {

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
                    activeParts: [],
                    approveEnabled: false,
                    rejectEnabled: false
                }),
                "viewModel"
            );

            this.getOwnerComponent()
                .getRouter()
                .getRoute("RouteApprover4")
                .attachPatternMatched(
                    this._loadRoleData,
                    this
                );
        },

        _vm: function () {

            return this.getView().getModel("viewModel");

        },

        // =============================================
        // ODATA V4 READ
        // =============================================

        _read: async function (
            path,
            filters = [],
            parameters = {}
        ) {

            const binding = this.getOwnerComponent()
                .getModel()
                .bindList(
                    path,
                    undefined,
                    undefined,
                    filters,
                    {
                        ...parameters,
                        $$groupId: "$direct"
                    }
                );

            try {

                const rows = [];

                while (true) {

                    const contexts =
                        await binding.requestContexts(
                            rows.length,
                            100
                        );

                    rows.push(
                        ...contexts.map(c => c.getObject())
                    );

                    if (
                        !contexts.length ||
                        (
                            binding.isLengthFinal() &&
                            rows.length >= binding.getLength()
                        )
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

                Object.entries(params).forEach(
                    ([key, value]) => {
                        binding.setParameter(key, value);
                    }
                );

                await binding.execute("$direct");

                return binding
                    .getBoundContext()
                    ?.getObject();

            } finally {

                binding.destroy();

            }
        },

        // =============================================
        // GET PENDING STAGE 05 QPRS
        // =============================================

        _pending: async function () {

            const result = await this._action(
                "getMyPendingQPRs",
                {
                    Mail: this.loginEmail,
                    Stage: STAGE
                }
            );

            if (!Array.isArray(result?.value)) {

                throw new Error(
                    "Invalid pending QPR response"
                );

            }

            return result.value.filter(
                r =>
                    r.CurrentStep === STAGE &&
                    r.OverallStat === "PENDING"
            );
        },

        // =============================================
        // LOAD USER ROLE AND PENDING QPRS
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

                this.loginEmail =
                    await this.getOwnerComponent()
                        .getLoggedInEmail();

                model.setProperty(
                    "/email",
                    this.loginEmail
                );

                // Validate Project Team - Parts Details role

                const roles = await this._read(
                    "/RoleAssignment",
                    [
                        eq("MailAddress", this.loginEmail),
                        eq("NewRole", ROLE)
                    ]
                );

                if (!roles.length) {

                    MessageBox.warning(
                        "You are not authorized for " + ROLE + "."
                    );

                    return;
                }

                // Fetch assigned pending QPRs

                const rows = (await this._pending()).map(
                    r => ({
                        ...r,
                        SelectionKey: identity(r)
                    })
                );

                model.setSizeLimit(
                    Math.max(100, rows.length)
                );

                model.setProperty(
                    "/allRoleData",
                    rows
                );

                // Unique assembler list

                const assemblerList = Array.from(
                    new Map(
                        rows.map(r => [
                            r.AssemblerId,
                            {
                                AssemblerId: r.AssemblerId,
                                AssemblerName: r.AssemblerName
                            }
                        ])
                    ).values()
                );

                model.setProperty(
                    "/assemblerList",
                    assemblerList
                );

                model.setProperty(
                    "/authorized",
                    true
                );

                if (!rows.length) {

                    MessageToast.show(
                        "No pending QPRs assigned to you."
                    );

                }

            } catch (error) {

                MessageBox.error(error.message);

            } finally {

                view.setBusy(false);

            }
        },

        // =============================================
        // CLEAR QPR DETAILS
        // =============================================

        _clearDetails: function () {

            const model = this._vm();

            this._loadedKey = null;
            this._selectOnLoad = false;

            [
                "lineItems",
                "activeParts"
            ].forEach(key => {

                model.setProperty("/" + key, []);

            });

            model.setProperty("/remarks", "");

            model.setProperty(
                "/approveEnabled",
                false
            );

            model.setProperty(
                "/rejectEnabled",
                false
            );

            this.byId("lineItemTable4")
                .removeSelections(true);
        },

        // =============================================
        // RESET SCREEN
        // =============================================

        resetScreen: function () {

            const model = this._vm();

            this._clearDetails();

            [
                "selectedAssemblerId",
                "selectedQPR",
                "selectedInvoice",
                "selectedSO"
            ].forEach(key => {

                model.setProperty("/" + key, "");

            });

            model.setProperty("/qprList", []);
        },

        // =============================================
        // ASSEMBLER CHANGE
        // =============================================

        onAssemblerChange: function (event) {

            const key = event.getSource()
                .getSelectedKey();

            const model = this._vm();

            this.resetScreen();

            const valid = model
                .getProperty("/assemblerList")
                .some(r => r.AssemblerId === key);

            model.setProperty(
                "/selectedAssemblerId",
                valid ? key : ""
            );

            if (!valid) {

                event.getSource().setValue("");

            }

            const qprList = valid
                ? model.getProperty("/allRoleData")
                    .filter(r => r.AssemblerId === key)
                : [];

            model.setProperty(
                "/qprList",
                qprList
            );
        },

        // =============================================
        // GET SELECTED QPR
        // =============================================

        _selected: function () {

            const model = this._vm();

            return model.getProperty("/qprList")
                .find(
                    r => r.SelectionKey ===
                        model.getProperty("/selectedQPR")
                );
        },

        // =============================================
        // QPR NUMBER CHANGE
        // =============================================

        onQPRChange: function (event) {

            this._clearDetails();

            const model = this._vm();

            model.setProperty(
                "/selectedQPR",
                event.getSource().getSelectedKey()
            );

            const row = this._selected();

            model.setProperty(
                "/selectedInvoice",
                row?.InvoiceNo || ""
            );

            model.setProperty(
                "/selectedSO",
                row?.SalesClaim || ""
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
        // GO BUTTON
        // =============================================

        onGoPress: async function () {

            const view = this.getView();
            const model = this._vm();
            const row = this._selected();

            if (view.getBusy()) {
                return;
            }

            if (
                !model.getProperty("/authorized") ||
                !row
            ) {

                MessageToast.show(
                    "Select an authorized QPR"
                );

                return;
            }

            this._clearDetails();

            view.setBusy(true);

            try {

                // Revalidate assigned workflow task

                const pending = await this._pending();

                const assigned = pending.some(
                    p => identity(p) === identity(row)
                );

                if (!assigned) {

                    throw new Error(
                        "QPR is no longer assigned to you"
                    );

                }

                // Read pending stage 05 line items

                const rows = await this._read(
                    "/QPRApprvHeaderItemSet",
                    [
                        ...this._filters(row),
                        eq("CurrentStep", STAGE),
                        eq("OverallStat", "PENDING")
                    ]
                );

                if (!rows.length) {

                    MessageToast.show(
                        "No pending items"
                    );

                    return;
                }

                // Load attachment metadata

                const documents = await this._read(
                    "/QPRDocumentSet",
                    this._filters(row),
                    {
                        $select:
                            "QprNumber,InvoiceNo,SalesClaim," +
                            "ItemNum,DocumentId,Filename," +
                            "Mimetype,FileType"
                    }
                );

                documents.forEach(document => {

                    document.MediaURL =
                        this._mediaURL(document);

                });

                rows.forEach(item => {

                    item.Images = documents.filter(
                        document =>
                            String(document.ItemNum).trim() ===
                            String(item.ItemNo).trim()
                    );

                });

                model.setSizeLimit(
                    Math.max(
                        100,
                        rows.length,
                        model.getProperty("/allRoleData").length
                    )
                );

                this._selectOnLoad = true;

                model.setProperty(
                    "/lineItems",
                    rows
                );

                this._loadedKey = identity(row);

                this.byId("lineItemTable4").selectAll();

                model.setProperty(
                    "/approveEnabled",
                    true
                );

                model.setProperty(
                    "/rejectEnabled",
                    true
                );

            } catch (error) {

                this._clearDetails();

                MessageBox.error(error.message);

            } finally {

                view.setBusy(false);

            }
        },

        // =============================================
        // TABLE UPDATE FINISHED
        // =============================================

        onTableUpdateFinished: function (event) {

            if (
                this._selectOnLoad &&
                this._vm().getProperty("/lineItems").length
            ) {
                event.getSource().selectAll();
                this._selectOnLoad = false;
            }
        },

        // =============================================
        // DISPATCH QUANTITY VALIDATION
        // =============================================

        _validDispatchQty: function (value, row) {

            const quantity = String(
                value ?? ""
            ).trim();

            const approved = Number(row.ApprvdQty);

            return (
                /^\d+(\.\d{1,3})?$/.test(quantity) &&
                Number.isFinite(approved) &&
                Number(quantity) >= 0 &&
                Number(quantity) >= approved
            );
        },

        onDispatchQtyChange: function (event) {

            const input = event.getSource();

            const context = input.getBindingContext(
                "viewModel"
            );

            const value = event.getParameter("value");

            if (!context) {
                return;
            }

            const row = context.getObject();

            this._vm().setProperty(
                context.getPath() + "/DispatchQty",
                value
            );

            const valid = this._validDispatchQty(
                value,
                row
            );

            input.setValueState(
                valid ? "None" : "Error"
            );

            input.setValueStateText(
                valid
                    ? ""
                    : "Dispatch Quantity must be at least " + Number(row.ApprvdQty)
            );
        },

        // =============================================
        // ACTIVE PART VALUE HELP
        // =============================================

        onPartValueHelp: async function (event) {

            const context = event.getSource()
                .getBindingContext("viewModel");

            const model = this._vm();
            const view = this.getView();

            if (view.getBusy() || !context) {
                return;
            }

            this._oSelectedPartRowContext = context;

            model.setProperty("/activeParts", []);

            if (!context.getObject().Plant) {

                MessageToast.show("Plant is missing");

                return;
            }

            view.setBusy(true);

            try {

                const parts = await this._read(
                    "/ActivePartSet",
                    [
                        eq("Plant", context.getObject().Plant)
                    ]
                );

                model.setSizeLimit(
                    Math.max(
                        100,
                        parts.length,
                        model.getProperty("/lineItems").length,
                        model.getProperty("/allRoleData").length
                    )
                );

                model.setProperty(
                    "/activeParts",
                    parts
                );

                const dialog = this.byId("activePartDialog4");

                dialog.getBinding("items").filter([]);

                dialog.open();

            } catch (error) {

                MessageBox.error(error.message);

            } finally {

                view.setBusy(false);

            }
        },

        onPartSearch: function (event) {

            const value = (
                event.getParameter("value") || ""
            ).trim();

            event.getSource()
                .getBinding("items")
                .filter(
                    value
                        ? [
                            new Filter({
                                filters: [
                                    new Filter(
                                        "Material",
                                        FilterOperator.Contains,
                                        value
                                    ),
                                    new Filter(
                                        "MaterialDesc",
                                        FilterOperator.Contains,
                                        value
                                    )
                                ],
                                and: false
                            })
                        ]
                        : []
                );
        },

        onPartConfirm: function (event) {

            const item = event.getParameter("selectedItem");
            const context = this._oSelectedPartRowContext;

            if (item && context) {

                const part = item
                    .getBindingContext("viewModel")
                    .getObject();

                const model = this._vm();

                model.setProperty(
                    context.getPath() + "/ModelCode",
                    part.Material
                );

                model.setProperty(
                    context.getPath() + "/ModelDesc",
                    part.MaterialDesc || ""
                );
            }

            this._oSelectedPartRowContext = null;
        },

        onPartCancel: function () {

            this._oSelectedPartRowContext = null;

        },

        // =============================================
        // TABLE CHECKBOX SELECTION
        // =============================================

        onSelectionChange: function (event) {

            this._vm().setProperty(
                "/approveEnabled",
                !!this._loadedKey &&
                event.getSource()
                    .getSelectedItems().length > 0
            );
        },

        // =============================================
        // PREPARE APPROVAL PAYLOAD
        // =============================================

        _payload: function (decision) {

            const model = this._vm();

            const row = this._selected();

            const rows = model.getProperty("/lineItems");

            const remarks = model
                .getProperty("/remarks")
                .trim();

            if (
                !model.getProperty("/authorized") ||
                !row ||
                this._loadedKey !== identity(row) ||
                !rows.length
            ) {

                throw new Error(
                    "Load an assigned QPR first"
                );

            }

            if (!remarks || remarks.length > 100) {

                throw new Error(
                    "Please enter remarks (maximum 100 characters)"
                );

            }

            const selected = new Set(
                this.byId("lineItemTable4")
                    .getSelectedItems()
                    .map(item =>
                        item.getBindingContext("viewModel")
                            .getObject().ItemNo
                    )
            );

            if (
                decision === "APPROVE" &&
                !selected.size
            ) {

                throw new Error(
                    "Select at least one item"
                );

            }

            const items = rows.map(item => {

                const accepted =
                    decision === "APPROVE" &&
                    selected.has(item.ItemNo);

                if (!accepted) {

                    return {
                        ItemNo: item.ItemNo,
                        Accepted: false
                    };

                }

                if (!this._validDispatchQty(item.DispatchQty, item)) {

                    throw new Error(
                        "Invalid Dispatch Quantity for item " +
                        item.ItemNo +
                        ". Must be at least " +
                        Number(item.ApprvdQty)
                    );

                }

                const modelCode = String(
                    item.ModelCode || ""
                ).trim();

                if (!modelCode) {

                    throw new Error(
                        "Select Part Number for item " +
                        item.ItemNo
                    );

                }

                return {
                    ItemNo: item.ItemNo,
                    Accepted: true,
                    DispatchQty: Number(item.DispatchQty),
                    ModelCode: modelCode,
                    ModelDesc: String(item.ModelDesc || "").trim()
                };
            });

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

        // =============================================
        // APPROVE
        // =============================================

        onApprove: function () {

            this._confirm("APPROVE");

        },

        // =============================================
        // REJECT
        // =============================================

        onReject: function () {

            this._confirm("REJECT");

        },

        // =============================================
        // CONFIRM APPROVAL / REJECTION
        // =============================================

        _confirm: function (decision) {

            try {

                this._payload(decision);

            } catch (error) {

                MessageBox.warning(error.message);

                return;
            }

            MessageBox.confirm(
                decision === "APPROVE"
                    ? "Approve selected items and forward to Finance INR Pricing?"
                    : "Reject all pending items?",
                {
                    onClose: action => {

                        if (action === MessageBox.Action.OK) {

                            this._process(decision);

                        }
                    }
                }
            );
        },

        // =============================================
        // PROCESS PROJECT TEAM - PARTS DETAILS APPROVAL
        // COMMON APPROVAL ACTION - STAGE 05
        // =============================================

        _process: async function (decision) {

            const view = this.getView();

            if (view.getBusy()) {
                return;
            }

            view.setBusy(true);

            try {

                const payload = this._payload(decision);

                console.log(
                    "Approver 4 Approval Payload:",
                    payload
                );

                // Common approval action

                const result = await this._action(
                    "processQPRApproval",
                    payload
                );

                console.log(
                    "Approver 4 Approval Response:",
                    result
                );

                if (result?.success !== true) {

                    throw new Error(
                        result?.message || "Processing failed"
                    );

                }

                this.resetScreen();

                MessageBox.success(
                    result.message || "QPR processed",
                    {
                        onClose: () => {

                            this._loadRoleData();

                        }
                    }
                );

            } catch (error) {

                console.error(
                    "Project Team - Parts Details Processing Error:",
                    error
                );

                MessageBox.error(
                    error.message || "Unable to process QPR"
                );

            } finally {

                view.setBusy(false);

            }
        },

        // =============================================
        // ODATA V4 MEDIA URL
        // =============================================

        _mediaURL: function (document) {

            const literal = value =>
                "'" +
                encodeURIComponent(
                    String(value).replace(/'/g, "''")
                ) +
                "'";

            const keys = [
                "InvoiceNo",
                "SalesClaim",
                "QprNumber",
                "ItemNum",
                "DocumentId"
            ];

            return "/odata/v4/ckdqpr/QPRDocumentSet(" +
                keys.map(
                    key => key + "=" + literal(document[key])
                ).join(",") +
                ")/Value";
        },

        // =============================================
        // IMAGE AND VIDEO FILTERS
        // =============================================

        _images: function (attachments) {

            return (attachments || []).filter(
                document =>
                    String(document.Mimetype || "")
                        .toLowerCase()
                        .startsWith("image/")
            );
        },

        _videos: function (attachments) {

            return (attachments || []).filter(
                document =>
                    String(document.Mimetype || "")
                        .toLowerCase()
                        .startsWith("video/")
            );
        },

        // =============================================
        // IMAGE FORMATTERS
        // =============================================

        hasImage: function (attachments) {

            return this._images(attachments).length > 0;

        },

        getFirstImage: function (attachments) {

            return this._images(attachments)[0]
                ?.MediaURL || "";

        },

        getImageCount: function (attachments) {

            const count = this._images(attachments).length;

            return count > 1
                ? "+" + (count - 1)
                : "";
        },

        hasMultipleImages: function (attachments) {

            return this._images(attachments).length > 1;

        },

        // =============================================
        // VIDEO FORMATTERS
        // =============================================

        hasVideo: function (attachments) {

            return this._videos(attachments).length > 0;

        },

        getVideoName: function (attachments) {

            return this._videos(attachments)[0]
                ?.Filename || "";

        },

        // =============================================
        // IMAGE AND VIDEO PREVIEW
        // =============================================

        onImagePreviewAll: function (event) {

            const documents = event.getSource()
                .getBindingContext("viewModel")
                ?.getObject().Images || [];

            if (!documents.length) {
                return;
            }

            this._aPreviewDocuments = documents;

            const dialog = this.byId(
                "imagePreviewDialog4"
            );

            dialog.destroyContent();

            documents.forEach(item => {

                const box = new HBox({
                    alignItems: "Center",
                    justifyContent: "Center",
                    width: "100%"
                });

                // Image preview

                if (this.hasImage([item])) {

                    box.addItem(
                        new Image({
                            src: item.MediaURL,
                            width: "450px",
                            densityAware: false
                        })
                    );

                }

                // Video preview

                else if (this.hasVideo([item])) {

                    const video = document.createElement(
                        "video"
                    );

                    video.controls = true;

                    video.preload = "metadata";

                    video.style.width = "450px";

                    video.src = item.MediaURL;

                    box.addItem(
                        new HTML({
                            content: video.outerHTML
                        })
                    );
                }

                // Individual download button

                box.addItem(
                    new Button({
                        icon: "sap-icon://download",
                        press: () => {

                            this._downloadFile(item);

                        }
                    })
                );

                dialog.addContent(box);

            });

            dialog.open();
        },

        // =============================================
        // DOWNLOAD ATTACHMENT
        // =============================================

        _downloadFile: async function (item) {

            try {

                const response = await fetch(
                    item.MediaURL,
                    {
                        credentials: "same-origin"
                    }
                );

                if (!response.ok) {

                    throw new Error("Download failed");

                }

                const blob = await response.blob();

                const url = URL.createObjectURL(blob);

                const link = document.createElement("a");

                link.href = url;

                link.download =
                    item.Filename || "attachment";

                document.body.appendChild(link);

                link.click();

                link.remove();

                setTimeout(
                    () => URL.revokeObjectURL(url),
                    1000
                );

            } catch (error) {

                MessageToast.show(error.message);

            }
        },

        // =============================================
        // DOWNLOAD ALL ATTACHMENTS
        // =============================================

        onDownloadAll: async function () {

            for (
                const item of
                this._aPreviewDocuments || []
            ) {

                await this._downloadFile(item);

            }
        },

        // =============================================
        // CLOSE PREVIEW
        // =============================================

        onClosePreview: function () {

            const dialog = this.byId(
                "imagePreviewDialog4"
            );

            dialog.close();

            dialog.destroyContent();

            this._aPreviewDocuments = [];
        },

        // =============================================
        // DATE FORMATTER
        // =============================================

        formatDate: function (value) {

            if (!value) {
                return "";
            }

            const date = new Date(value);

            return Number.isNaN(date.getTime())
                ? ""
                : date.toLocaleDateString("en-GB");
        },

        // =============================================
        // REFRESH
        // =============================================

        onRefresh: function () {

            this._loadRoleData();

        },

        // =============================================
        // BACK NAVIGATION
        // =============================================

        onBack: function () {

            this.getOwnerComponent()
                .getRouter()
                .navTo(
                    "Routeapprover_main",
                    {},
                    true
                );
        },

        // =============================================
        // DESTROY
        // =============================================

        onExit: function () {

            this.getOwnerComponent()
                .getRouter()
                .getRoute("RouteApprover4")
                .detachPatternMatched(
                    this._loadRoleData,
                    this
                );
        }

    });

});