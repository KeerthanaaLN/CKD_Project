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

    const STAGE = "02";

    const ROLE =
        "QPR Acceptance CKD Assembler Quality";

    return Controller.extend("ns.approver.controller.Approver1", {

        // =============================================
        // INITIALIZATION
        // =============================================

        onInit: function () {

            const oModel = new JSONModel({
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
                createdBy: "",
                approveEnabled: false,
                rejectEnabled: false,

                defectTypeList: [
                    {
                        key: "Accept",
                        text: "Accept"
                    },
                    {
                        key: "Reject",
                        text: "Reject"
                    }
                ]
            });

            this.getView().setModel(
                oModel,
                "viewModel"
            );

            this.loginEmail = "";

            this.getOwnerComponent()
                .getRouter()
                .getRoute("RouteApprover1")
                .attachPatternMatched(
                    this._onRouteMatched,
                    this
                );
        },

        _onRouteMatched: function () {

            this._loadRoleData();

        },

        _getVM: function () {

            return this.getView()
                .getModel("viewModel");

        },

        // =============================================
        // ODATA V4 READ
        // =============================================

        _readV4: async function (
            sPath,
            aFilters,
            mParameters
        ) {

            const oModel =
                this.getOwnerComponent().getModel();

            const oBinding = oModel.bindList(
                sPath,
                undefined,
                undefined,
                aFilters || [],
                Object.assign({
                    $$groupId: "$direct"
                }, mParameters || {})
            );

            try {

                const aData = [];

                let iStart = 0;

                const iPageSize = 100;

                while (true) {

                    const aContexts =
                        await oBinding.requestContexts(
                            iStart,
                            iPageSize
                        );

                    aContexts.forEach(function (oContext) {

                        aData.push(
                            oContext.getObject()
                        );

                    });

                    iStart += aContexts.length;

                    if (
                        !aContexts.length ||
                        (
                            oBinding.isLengthFinal() &&
                            iStart >= oBinding.getLength()
                        )
                    ) {
                        break;
                    }
                }

                return aData;

            } finally {

                oBinding.destroy();

            }
        },

        // =============================================
        // ODATA V4 ACTION
        // =============================================

        _executeAction: async function (
            sAction,
            oParameters
        ) {

            const oModel =
                this.getOwnerComponent().getModel();

            const oBinding = oModel.bindContext(
                "/" + sAction + "(...)"
            );

            try {

                Object.keys(oParameters)
                    .forEach(function (sKey) {

                        oBinding.setParameter(
                            sKey,
                            oParameters[sKey]
                        );

                    });

                await oBinding.execute("$direct");

                const oContext =
                    oBinding.getBoundContext();

                return oContext
                    ? oContext.getObject()
                    : null;

            } finally {

                oBinding.destroy();

            }
        },

        // =============================================
        // LOAD ROLE AND PENDING QPRS
        // =============================================

        _loadRoleData: async function () {

            const oView = this.getView();

            const oVM = this._getVM();

            if (oView.getBusy()) {
                return;
            }

            this.resetScreen();

            oVM.setProperty("/authorized", false);
            oVM.setProperty("/allRoleData", []);
            oVM.setProperty("/assemblerList", []);

            oView.setBusy(true);

            try {

                // Get email from Component.js

                this.loginEmail =
                    await this.getOwnerComponent()
                        .getLoggedInEmail();

                oVM.setProperty(
                    "/email",
                    this.loginEmail
                );

                console.log(
                    "Approver 1 Email:",
                    this.loginEmail
                );

                // Validate required role

                const aRoles = await this._readV4(
                    "/RoleAssignment",
                    [
                        new Filter(
                            "MailAddress",
                            FilterOperator.EQ,
                            this.loginEmail
                        ),
                        new Filter(
                            "NewRole",
                            FilterOperator.EQ,
                            ROLE
                        )
                    ]
                );

                if (!aRoles.length) {

                    MessageBox.warning(
                        "You are not authorized for " + ROLE,
                        {
                            onClose: () => this.onBack()
                        }
                    );

                    return;
                }

                // Fetch only assigned pending QPRs

                const aData =
                    await this._getPendingQPRs();

                const aQPRData = aData.map(
                    function (oItem) {

                        return Object.assign({}, oItem, {

                            SelectionKey: JSON.stringify([
                                oItem.QprNumber,
                                oItem.InvoiceNo,
                                oItem.SalesClaim
                            ]),

                            SalesOrder: oItem.SalesClaim

                        });

                    }
                );

                oVM.setSizeLimit(
                    Math.max(100, aQPRData.length)
                );

                oVM.setProperty(
                    "/allRoleData",
                    aQPRData
                );

                // Prepare unique assembler list

                const oAssemblerMap = new Map();

                aQPRData.forEach(function (oItem) {

                    if (oItem.AssemblerId) {

                        oAssemblerMap.set(
                            oItem.AssemblerId,
                            {
                                AssemblerId:
                                    oItem.AssemblerId,

                                AssemblerName:
                                    oItem.AssemblerName || ""
                            }
                        );

                    }

                });

                oVM.setProperty(
                    "/assemblerList",
                    Array.from(oAssemblerMap.values())
                );

                oVM.setProperty("/authorized", true);

                console.log("Approver Stage:", STAGE);

                console.table(aQPRData);

                if (!aQPRData.length) {

                    MessageToast.show(
                        "No pending QPRs assigned to you."
                    );

                }

            } catch (oError) {

                console.error(
                    "Load Role Data Error:",
                    oError
                );

                MessageBox.error(
                    oError.message ||
                    "Failed to load pending QPRs."
                );

            } finally {

                oView.setBusy(false);

            }
        },

        _getPendingQPRs: async function () {

            const oResult = await this._executeAction(
                "getMyPendingQPRs",
                {
                    Mail: this.loginEmail,
                    Stage: STAGE
                }
            );

            if (
                !oResult ||
                !Array.isArray(oResult.value)
            ) {

                throw new Error(
                    "Invalid pending QPR response."
                );

            }

            return oResult.value.filter(
                function (oItem) {

                    return (
                        oItem.CurrentStep === STAGE &&
                        oItem.OverallStat === "PENDING"
                    );

                }
            );
        },

        // =============================================
        // ASSEMBLER CHANGE
        // =============================================

        onAssemblerChange: function (oEvent) {

            const oVM = this._getVM();

            const oCombo = oEvent.getSource();

            const sAssemblerId =
                oCombo.getSelectedKey();

            this._clearQPRDetails();

            oVM.setProperty("/selectedQPR", "");
            oVM.setProperty("/selectedInvoice", "");
            oVM.setProperty("/selectedSO", "");
            oVM.setProperty("/qprList", []);

            const aAssemblers =
                oVM.getProperty("/assemblerList") || [];

            const oAssembler = aAssemblers.find(
                function (oItem) {

                    return oItem.AssemblerId ===
                        sAssemblerId;

                }
            );

            if (!oAssembler) {

                oVM.setProperty(
                    "/selectedAssemblerId",
                    ""
                );

                oCombo.setSelectedKey("");
                oCombo.setValue("");

                return;
            }

            oVM.setProperty(
                "/selectedAssemblerId",
                sAssemblerId
            );

            this._loadQPRForAssembler(
                sAssemblerId
            );

        },

        // =============================================
        // LOAD QPR FOR SELECTED ASSEMBLER
        // =============================================

        _loadQPRForAssembler: function (
            sAssemblerId
        ) {

            const oVM = this._getVM();

            const aAllData =
                oVM.getProperty("/allRoleData") || [];

            const aQPRData = aAllData.filter(
                function (oItem) {

                    return oItem.AssemblerId ===
                        sAssemblerId;

                }
            );

            oVM.setProperty(
                "/qprList",
                aQPRData
            );

        },

        // =============================================
        // QPR CHANGE
        // =============================================

        onQPRChange: function (oEvent) {

            const oVM = this._getVM();

            const sKey =
                oEvent.getSource().getSelectedKey();

            this._clearQPRDetails();

            oVM.setProperty(
                "/selectedQPR",
                sKey
            );

            const oQPR = this._getSelectedQPR();

            oVM.setProperty(
                "/selectedInvoice",
                oQPR ? oQPR.InvoiceNo : ""
            );

            oVM.setProperty(
                "/selectedSO",
                oQPR ? oQPR.SalesClaim : ""
            );

        },

        _getSelectedQPR: function () {

            const oVM = this._getVM();

            const sKey =
                oVM.getProperty("/selectedQPR");

            const sAssemblerId =
                oVM.getProperty("/selectedAssemblerId");

            const aQPRData =
                oVM.getProperty("/qprList") || [];

            return aQPRData.find(function (oItem) {

                return (
                    oItem.SelectionKey === sKey &&
                    oItem.AssemblerId === sAssemblerId
                );

            });

        },

        // =============================================
        // QPR COMPOSITE FILTER
        // =============================================

        _getQPRFilters: function (oQPR) {

            return [

                new Filter(
                    "QprNumber",
                    FilterOperator.EQ,
                    oQPR.QprNumber
                ),

                new Filter(
                    "InvoiceNo",
                    FilterOperator.EQ,
                    oQPR.InvoiceNo
                ),

                new Filter(
                    "SalesClaim",
                    FilterOperator.EQ,
                    oQPR.SalesClaim
                )

            ];
        },

        // =============================================
        // GO BUTTON
        // =============================================

        onGoPress: async function () {

            const oView = this.getView();

            const oVM = this._getVM();

            if (oView.getBusy()) {
                return;
            }

            if (!oVM.getProperty("/authorized")) {

                MessageToast.show(
                    "You are not authorized."
                );

                return;
            }

            if (!oVM.getProperty("/selectedAssemblerId")) {

                MessageToast.show(
                    "Select Assembler ID"
                );

                return;
            }

            const oQPR = this._getSelectedQPR();

            if (!oQPR) {

                MessageToast.show(
                    "Select QPR Number"
                );

                return;
            }

            this._clearQPRDetails();

            oView.setBusy(true);

            try {

                // Recheck pending assignment

                const aPending =
                    await this._getPendingQPRs();

                const bAssigned = aPending.some(
                    function (oItem) {

                        return (
                            oItem.QprNumber === oQPR.QprNumber &&
                            oItem.InvoiceNo === oQPR.InvoiceNo &&
                            oItem.SalesClaim === oQPR.SalesClaim
                        );

                    }
                );

                if (!bAssigned) {

                    throw new Error(
                        "This QPR is no longer pending with you."
                    );

                }

                const aFilters =
                    this._getQPRFilters(oQPR);

                // Read QPR items for stage 02

                const aItems = await this._readV4(
                    "/QPRApprvHeaderItemSet",
                    aFilters.concat([

                        new Filter(
                            "CurrentStep",
                            FilterOperator.EQ,
                            STAGE
                        ),

                        new Filter(
                            "OverallStat",
                            FilterOperator.EQ,
                            "PENDING"
                        )

                    ])
                );

                if (!aItems.length) {

                    MessageToast.show(
                        "No pending line items found."
                    );

                    return;
                }

                // Retain all backend fields

                const aFinalData = aItems.map(
                    function (oItem) {

                        return Object.assign({}, oItem, {

                            DefectType:
                                ["Accept", "Reject"].includes(
                                    oItem.DefectType
                                )
                                    ? oItem.DefectType
                                    : "",

                            Images: []

                        });

                    }
                );

                oVM.setSizeLimit(
                    Math.max(
                        100,
                        aFinalData.length,
                        oVM.getProperty("/allRoleData").length
                    )
                );

                oVM.setProperty(
                    "/lineItems",
                    aFinalData
                );

                oVM.setProperty(
                    "/createdBy",
                    aFinalData[0].CreatedBy || ""
                );

                // Load images and videos

                await this._loadImages(oQPR);

                const oTable =
                    this.byId("lineItemTable1");

                oTable.removeSelections(true);

                oTable.selectAll();

                oVM.setProperty(
                    "/approveEnabled",
                    oTable.getSelectedItems().length > 0
                );

                oVM.setProperty(
                    "/rejectEnabled",
                    true
                );

                console.table(aFinalData);

            } catch (oError) {

                this._clearQPRDetails();

                console.error(
                    "QPR Loading Error:",
                    oError
                );

                MessageBox.error(
                    oError.message ||
                    "Error loading QPR details."
                );

            } finally {

                oView.setBusy(false);

            }
        },

        // =============================================
        // LOAD IMAGES AND VIDEOS
        // =============================================

        _loadImages: async function (oQPR) {

            const oVM = this._getVM();

            const aDocuments = await this._readV4(
                "/QPRDocumentSet",
                this._getQPRFilters(oQPR),
                {
                    $select:
                        "QprNumber,InvoiceNo,SalesClaim," +
                        "ItemNum,DocumentId,Filename," +
                        "Mimetype,FileType"
                }
            );

            const oDocumentMap = new Map();

            aDocuments.forEach((oDoc) => {

                const sItemNo =
                    String(oDoc.ItemNum).trim();

                const oDocument = Object.assign(
                    {},
                    oDoc,
                    {
                        MediaURL: this._getMediaURL(oDoc)
                    }
                );

                if (!oDocumentMap.has(sItemNo)) {

                    oDocumentMap.set(sItemNo, []);

                }

                oDocumentMap.get(sItemNo)
                    .push(oDocument);

            });

            const aLines =
                oVM.getProperty("/lineItems") || [];

            aLines.forEach(function (oLine) {

                const sItemNo =
                    String(oLine.ItemNo).trim();

                oLine.Images =
                    oDocumentMap.get(sItemNo) || [];

            });

            oVM.setProperty("/lineItems", aLines);

            oVM.refresh(true);

        },

        // =============================================
        // ODATA V4 MEDIA URL
        // =============================================

        _getMediaURL: function (oDoc) {

            const fnLiteral = function (vValue) {

                return "'" + encodeURIComponent(
                    String(vValue).replace(/'/g, "''")
                ) + "'";

            };

            return "/odata/v4/ckdqpr/QPRDocumentSet(" +

                "InvoiceNo=" +
                fnLiteral(oDoc.InvoiceNo) +

                ",SalesClaim=" +
                fnLiteral(oDoc.SalesClaim) +

                ",QprNumber=" +
                fnLiteral(oDoc.QprNumber) +

                ",ItemNum=" +
                fnLiteral(oDoc.ItemNum) +

                ",DocumentId=" +
                fnLiteral(oDoc.DocumentId) +

                ")/Value";

        },

        // =============================================
        // TABLE CHECKBOX SELECTION
        // =============================================

        onSelectionChange: function (oEvent) {

            const oVM = this._getVM();

            const bSelected =
                oEvent.getSource()
                    .getSelectedItems().length > 0;

            oVM.setProperty(
                "/approveEnabled",
                oVM.getProperty("/authorized") &&
                bSelected
            );

        },

        // =============================================
        // VALIDATE DEFECT STATUS
        // =============================================

        _validateDefectStatus: function (
            sAction
        ) {

            const oVM = this._getVM();

            const aRows =
                oVM.getProperty("/lineItems") || [];

            if (
                !oVM.getProperty("/authorized") ||
                !this._getSelectedQPR()
            ) {

                MessageBox.warning(
                    "Load an authorized QPR first."
                );

                return false;
            }

            if (!aRows.length) {

                MessageBox.warning(
                    "No line items available."
                );

                return false;
            }

            const sRemarks = String(
                oVM.getProperty("/remarks") || ""
            ).trim();

            if (!sRemarks) {

                MessageToast.show(
                    "Remarks is mandatory."
                );

                return false;
            }

            if (sRemarks.length > 100) {

                MessageToast.show(
                    "Remarks must not exceed 100 characters."
                );

                return false;
            }

            const bHasInvalidStatus = aRows.some(
                function (oRow) {

                    return ![
                        "Accept",
                        "Reject"
                    ].includes(oRow.DefectType);

                }
            );

            if (bHasInvalidStatus) {

                MessageBox.warning(
                    "Select Defect Status for all line items."
                );

                return false;
            }

            if (sAction === "APPROVE") {

                const aSelectedItems =
                    this.byId("lineItemTable1")
                        .getSelectedItems();

                if (!aSelectedItems.length) {

                    MessageToast.show(
                        "Select at least one line item."
                    );

                    return false;
                }

                const bHasAccepted = aRows.some(
                    function (oRow) {

                        return oRow.DefectType === "Accept";

                    }
                );

                if (!bHasAccepted) {

                    MessageBox.warning(
                        "All items are rejected. Approval is not allowed."
                    );

                    return false;
                }

                const oSelectedKeys = new Set(
                    aSelectedItems.map(function (oItem) {

                        return oItem
                            .getBindingContext("viewModel")
                            .getObject().ItemNo;

                    })
                );

                const bMismatch = aRows.some(
                    function (oRow) {

                        return (
                            oSelectedKeys.has(oRow.ItemNo) !==
                            (oRow.DefectType === "Accept")
                        );

                    }
                );

                if (bMismatch) {

                    MessageBox.warning(
                        "Select the accepted items and deselect the rejected items."
                    );

                    return false;
                }

            }

            return true;

        },

        // =============================================
        // APPROVE
        // =============================================

        onApprove: function () {

            if (!this._validateDefectStatus("APPROVE")) {
                return;
            }

            MessageBox.confirm(
                "Approve the selected items and forward the QPR to Manufacturing Quality?",
                {
                    title: "Approval Confirmation",

                    onClose: (sAction) => {

                        if (
                            sAction === MessageBox.Action.OK
                        ) {

                            this._processDecision("APPROVE");

                        }

                    }
                }
            );

        },

        // =============================================
        // REJECT
        // =============================================

        onReject: function () {

            if (!this._validateDefectStatus("REJECT")) {
                return;
            }

            MessageBox.warning(
                "Are you sure you want to reject all line items?",
                {
                    title: "Rejection Confirmation",

                    actions: [
                        MessageBox.Action.OK,
                        MessageBox.Action.CANCEL
                    ],

                    onClose: (sAction) => {

                        if (
                            sAction === MessageBox.Action.OK
                        ) {

                            this._processDecision("REJECT");

                        }

                    }
                }
            );

        },

        // =============================================
        // PROCESS APPROVAL / REJECTION
        // =============================================

        _processDecision: async function (
            sDecision
        ) {

            const oView = this.getView();

            const oVM = this._getVM();

            if (
                oView.getBusy() ||
                !this._validateDefectStatus(sDecision)
            ) {
                return;
            }

            const oQPR = this._getSelectedQPR();

            const aRows =
                oVM.getProperty("/lineItems") || [];

            const aSelectedItems =
                this.byId("lineItemTable1")
                    .getSelectedItems();

            const oSelectedKeys = new Set(
                aSelectedItems.map(function (oItem) {

                    return oItem
                        .getBindingContext("viewModel")
                        .getObject().ItemNo;

                })
            );

            const aItems = aRows.map(
                function (oRow) {

                    return {

                        ItemNo: oRow.ItemNo,

                        DefectType:
                            sDecision === "REJECT"
                                ? "Reject"
                                : (
                                    oSelectedKeys.has(oRow.ItemNo)
                                        ? "Accept"
                                        : "Reject"
                                )

                    };

                }
            );

            const oPayload = {

                Mail: this.loginEmail,

                QprNumber: oQPR.QprNumber,

                InvoiceNo: oQPR.InvoiceNo,

                SalesClaim: oQPR.SalesClaim,

                Decision: sDecision,

                Remarks: String(
                    oVM.getProperty("/remarks")
                ).trim(),

                Items: aItems

            };

            console.log(
                "Approval Payload:",
                oPayload
            );

            oView.setBusy(true);

            try {

                const oResult =
                    await this._executeAction(
                        "processQPRAcceptance",
                        oPayload
                    );

                if (
                    !oResult ||
                    oResult.success !== true
                ) {

                    throw new Error(
                        oResult?.message ||
                        "QPR processing failed."
                    );

                }

                this.resetScreen();

                MessageBox.success(
                    oResult.message ||
                    (
                        sDecision === "APPROVE"
                            ? "QPR approved successfully."
                            : "QPR rejected successfully."
                    ),
                    {
                        title: "Success",

                        onClose: () => {

                            this._loadRoleData();

                        }
                    }
                );

            } catch (oError) {

                console.error(
                    "QPR Processing Error:",
                    oError
                );

                MessageBox.error(
                    oError.message ||
                    "Unable to process QPR."
                );

            } finally {

                oView.setBusy(false);

            }
        },

        // =============================================
        // IMAGE FORMATTERS
        // =============================================

        hasImage: function (aImages) {

            return (aImages || []).some(
                function (oDoc) {

                    return String(
                        oDoc.Mimetype || ""
                    ).toLowerCase().startsWith("image/");

                }
            );

        },

        getFirstImage: function (aImages) {

            const oImage = (aImages || []).find(
                function (oDoc) {

                    return String(
                        oDoc.Mimetype || ""
                    ).toLowerCase().startsWith("image/");

                }
            );

            return oImage
                ? oImage.MediaURL
                : "";

        },

        getImageCount: function (aImages) {

            const iCount = (aImages || []).filter(
                function (oDoc) {

                    return String(
                        oDoc.Mimetype || ""
                    ).toLowerCase().startsWith("image/");

                }
            ).length;

            return iCount > 1
                ? "+" + (iCount - 1)
                : "";

        },

        hasMultipleImages: function (aImages) {

            return (aImages || []).filter(
                function (oDoc) {

                    return String(
                        oDoc.Mimetype || ""
                    ).toLowerCase().startsWith("image/");

                }
            ).length > 1;

        },

        // =============================================
        // VIDEO FORMATTERS
        // =============================================

        hasVideo: function (aImages) {

            return (aImages || []).some(
                function (oDoc) {

                    return String(
                        oDoc.Mimetype || ""
                    ).toLowerCase().startsWith("video/");

                }
            );

        },

        getVideoName: function (aImages) {

            const oVideo = (aImages || []).find(
                function (oDoc) {

                    return String(
                        oDoc.Mimetype || ""
                    ).toLowerCase().startsWith("video/");

                }
            );

            return oVideo
                ? oVideo.Filename || "Video"
                : "";

        },

        // =============================================
        // IMAGE AND VIDEO PREVIEW
        // =============================================

        onImagePreviewAll: function (oEvent) {

            const oContext =
                oEvent.getSource()
                    .getBindingContext("viewModel");

            if (!oContext) {
                return;
            }

            const oRow = oContext.getObject();

            const aImages = oRow.Images || [];

            if (!aImages.length) {

                MessageToast.show(
                    "No image or video available."
                );

                return;
            }

            this._aPreviewDocuments = aImages;

            const oDialog =
                this.byId("imagePreviewDialog1");

            oDialog.destroyContent();

            aImages.forEach((oDoc) => {

                const sMimeType = String(
                    oDoc.Mimetype || ""
                ).toLowerCase();

                const sURL = oDoc.MediaURL;

                const oHBox = new HBox({

                    width: "100%",

                    justifyContent: "Center",

                    alignItems: "Center"

                }).addStyleClass("sapUiSmallMarginBottom");

                // Image preview

                if (
                    [
                        "image/jpeg",
                        "image/png",
                        "image/webp"
                    ].includes(sMimeType)
                ) {

                    oHBox.addItem(

                        new Image({

                            width: "450px",

                            densityAware: false,

                            decorative: false,

                            src: sURL

                        })

                    );

                }

                // Video preview

                else if (
                    [
                        "video/mp4",
                        "video/webm"
                    ].includes(sMimeType)
                ) {

                    const oVideo =
                        document.createElement("video");

                    oVideo.controls = true;

                    oVideo.preload = "metadata";

                    oVideo.style.width = "450px";

                    oVideo.style.maxHeight = "300px";

                    oVideo.style.background = "#000";

                    oVideo.src = sURL;

                    oHBox.addItem(

                        new HTML({

                            content: oVideo.outerHTML

                        })

                    );

                }

                // Individual download button

                oHBox.addItem(

                    new Button({

                        icon: "sap-icon://download",

                        type: "Transparent",

                        tooltip: "Download",

                        press: () => {

                            this._downloadFile(
                                sURL,
                                oDoc.Filename
                            );

                        }

                    })

                );

                oDialog.addContent(oHBox);

            });

            oDialog.open();

        },

        // =============================================
        // DOWNLOAD INDIVIDUAL FILE
        // =============================================

        _downloadFile: async function (
            sURL,
            sFileName
        ) {

            try {

                const oResponse = await fetch(
                    sURL,
                    {
                        credentials: "same-origin"
                    }
                );

                if (!oResponse.ok) {

                    throw new Error(
                        "Unable to download attachment."
                    );

                }

                const oBlob = await oResponse.blob();

                const sObjectURL =
                    URL.createObjectURL(oBlob);

                const oLink =
                    document.createElement("a");

                oLink.href = sObjectURL;

                oLink.download =
                    sFileName || "attachment";

                document.body.appendChild(oLink);

                oLink.click();

                oLink.remove();

                setTimeout(function () {

                    URL.revokeObjectURL(sObjectURL);

                }, 1000);

            } catch (oError) {

                console.error(
                    "Download Error:",
                    oError
                );

                MessageToast.show(
                    "Unable to download file."
                );

            }

        },

        // =============================================
        // DOWNLOAD ALL ATTACHMENTS
        // =============================================

        onDownloadAll: async function () {

            const aDocuments =
                this._aPreviewDocuments || [];

            if (!aDocuments.length) {

                MessageToast.show(
                    "No files available for download."
                );

                return;
            }

            for (const oDoc of aDocuments) {

                await this._downloadFile(
                    oDoc.MediaURL,
                    oDoc.Filename
                );

            }

        },

        onClosePreview: function () {

            const oDialog =
                this.byId("imagePreviewDialog1");

            oDialog.close();

            oDialog.destroyContent();

            this._aPreviewDocuments = [];

        },

        // =============================================
        // DATE FORMATTER
        // =============================================

        formatDate: function (vDate) {

            if (!vDate) {
                return "";
            }

            const oDate = new Date(vDate);

            if (Number.isNaN(oDate.getTime())) {
                return "";
            }

            return oDate.toLocaleDateString("en-GB");

        },

        // =============================================
        // CLEAR QPR DETAILS
        // =============================================

        _clearQPRDetails: function () {

            const oVM = this._getVM();

            oVM.setProperty("/lineItems", []);

            oVM.setProperty("/remarks", "");

            oVM.setProperty("/createdBy", "");

            oVM.setProperty("/approveEnabled", false);

            oVM.setProperty("/rejectEnabled", false);

            const oTable =
                this.byId("lineItemTable1");

            if (oTable) {

                oTable.removeSelections(true);

            }

        },

        // =============================================
        // RESET SCREEN
        // =============================================

        resetScreen: function () {

            const oVM = this._getVM();

            oVM.setProperty("/selectedAssemblerId", "");

            oVM.setProperty("/selectedQPR", "");

            oVM.setProperty("/selectedInvoice", "");

            oVM.setProperty("/selectedSO", "");

            oVM.setProperty("/qprList", []);

            this._clearQPRDetails();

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
                .getRoute("RouteApprover1")
                .detachPatternMatched(
                    this._onRouteMatched,
                    this
                );

        }

    });

});