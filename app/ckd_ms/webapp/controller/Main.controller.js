sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageToast",
    "sap/m/MessageBox",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/m/SelectDialog",
    "sap/m/StandardListItem",
    "sap/m/Dialog",
    "sap/m/Button",
    "sap/m/Image",
    "sap/m/VBox",
    "sap/m/Text",
    "sap/m/HBox",
    "sap/ui/core/HTML"
], function (
    Controller,
    JSONModel,
    MessageToast,
    MessageBox,
    Filter,
    FilterOperator,
    SelectDialog,
    StandardListItem,
    Dialog,
    Button,
    Image,
    VBox,
    Text,
    HBox,
    HTML
) {
    "use strict";

    return Controller.extend("ns.ckdms.controller.Main", {

        // =============================================
        // INITIALIZATION
        // =============================================

        onInit: function () {

            this._numberRanges = {
        ITM: 0,
        IMG: 0,
        VID: 0
    };

            var oData = {

                 

                header: {
                    InvoiceNo: "",
                    SalesClaim: "",
                    ContRecptDate: null,
                    UnpackDate: null,
                    AssemblerName: "",
                    AssemblerId: "",
                    Country: "",
                    CountryCode: "",
                    Department: "",
                    Plant: "",
                    CurrencySd: "",
                    Currency: "INR"
                },

                items: [],

                headerItemRecords: [],

                draft: {
                    exist: false,
                    status: "NEW",
                    modifiedAt: "",
                    message: ""
                },

                modelFamilyList: [],
                modelCodeList: [],
                modelDescList: [],
                departmentList: [],
                plantList: [],
                caseNumberList: [],
                huNumberList: [],
                partConditionList: [],
                packConditionList: [],
                defectNatureList: [],
                defectConditionList: [],
                ownershipList: [],
                uomList: [],

                ui: {
                    headerFieldsEnabled: false,
                    invoiceEnabled: false,
                    salesOrderEnabled: false,
                    actionButtonsEnabled: false,
                    goEnabled: false,
                    todayDate: new Date()
                }
            };

            // Main application model

            var oCkdModel = new JSONModel(oData);

            this.getView().setModel(
                oCkdModel,
                "ckdModel"
            );

            this.getView().setModel(new JSONModel({ invoices: [] }), "invoiceModel");
            this.loginEmail = "";
            this._loadSalesInvoices();
        },

        // =============================================
        // ODATA V4 READ HELPER
        // =============================================

        _readV4: async function (
            oModel,
            sPath,
            aFilters
        ) {

            var oBinding;

            try {

                oBinding = oModel.bindList(
                    sPath,
                    undefined,
                    undefined,
                    aFilters || [],
                    {
                        $$groupId: "$direct"
                    }
                );

                var aResults = [];

                var iStart = 0;

                var iPageSize = 200;

                while (true) {

                    var aContexts =
                        await oBinding.requestContexts(
                            iStart,
                            iPageSize
                        );

                    aContexts.forEach(function (oContext) {

                        aResults.push(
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

                return aResults;

            } finally {

                if (oBinding) {
                    oBinding.destroy();
                }
            }
        },

        // =============================================
        // FETCH EMAIL BASED INVOICE AND SALES ORDER
        // =============================================



        _loadSalesInvoices: async function () {

            var oView = this.getView();
            var oComponent = this.getOwnerComponent();
            var oCkdModel = oView.getModel("ckdModel");
            var oInvoiceModel = oView.getModel("invoiceModel");

            oView.setBusy(true);

            oInvoiceModel.setProperty("/invoices", []);

            oCkdModel.setProperty("/header/InvoiceNo", "");
            oCkdModel.setProperty("/header/SalesClaim", "");

            [
                "invoiceEnabled",
                "salesOrderEnabled",
                "goEnabled",
                "headerFieldsEnabled",
                "actionButtonsEnabled"
            ].forEach(function (sKey) {
                oCkdModel.setProperty("/ui/" + sKey, false);
            });

            try {

                // Get logged-in email from Component.js

                this.loginEmail =
                    await oComponent.getLoggedInEmail();

                console.log("Main Screen Email:", this.loginEmail);

                // Filter records based on email

                var aFilters = [
                    new Filter(
                        "Mail",
                        FilterOperator.EQ,
                        this.loginEmail
                    )
                ];

                // Correct OData entity name

                var aInvoices = await this._readV4(
                    oComponent.getModel(),
                    "/SalesInvoiceSetSet",
                    aFilters
                );

                console.log("Backend Response:", aInvoices);

                // Format invoice and sales order

                aInvoices = aInvoices.map(function (oRow) {

                    return Object.assign({}, oRow, {
                        InvoiceNo: String(oRow.InvoiceNo ?? ""),
                        SalesOrder: String(oRow.SalesOrder ?? "")
                    });

                });

                // Update invoice model

                oInvoiceModel.setSizeLimit(
                    Math.max(100, aInvoices.length)
                );

                oInvoiceModel.setProperty(
                    "/invoices",
                    aInvoices
                );

                // Enable invoice and sales order fields

                oCkdModel.setProperty(
                    "/ui/invoiceEnabled",
                    aInvoices.some(r => !!r.InvoiceNo)
                );

                oCkdModel.setProperty(
                    "/ui/salesOrderEnabled",
                    aInvoices.some(r => !!r.SalesOrder)
                );

                console.table(aInvoices);

                if (!aInvoices.length) {

                    MessageToast.show(
                        "No invoices found for " + this.loginEmail
                    );
                }

            } catch (oError) {

                console.error(
                    "Sales Invoice fetching failed:",
                    oError
                );

                MessageBox.error(
                    oError.message ||
                    "Unable to load sales invoices."
                );

            } finally {

                oView.setBusy(false);
            }

        },


        // =============================================
        // INVOICE NUMBER VALUE HELP
        // =============================================

        onInvoiceValueHelp: function () {

            var that = this; // NEW LINE

            var oView = this.getView();

            if (!this._oInvoiceVH) {

                this._oInvoiceVH = new SelectDialog({

                    title: "Select Invoice Number",

                    noDataText: "No Invoice Number found",

                    multiSelect: false,

                    // Search Invoice Number

                    liveChange: function (oEvent) {

                        var sValue =
                            oEvent.getParameter("value");

                        var oBinding = oEvent
                            .getSource()
                            .getBinding("items");

                        var aFilters = [];

                        if (sValue) {

                            aFilters.push(

                                new Filter(
                                    "InvoiceNo",
                                    FilterOperator.Contains,
                                    sValue
                                )

                            );
                        }

                        oBinding.filter(aFilters);
                    },

                    // Select Invoice Number

                    confirm: function (oEvent) {

                        var oItem = oEvent.getParameter(
                            "selectedItem"
                        );

                        if (!oItem) {
                            return;
                        }

                        that._resetHeaderDetails();

                        var oSelected = oItem
                            .getBindingContext("invoiceModel")
                            .getObject();

                        var oCkdModel =
                            oView.getModel("ckdModel");

                        // Populate Invoice Number

                        oCkdModel.setProperty(
                            "/header/InvoiceNo",
                            oSelected.InvoiceNo
                        );

                        // Populate corresponding Sales Order

                        oCkdModel.setProperty(
                            "/header/SalesClaim",
                            oSelected.SalesOrder
                        );

                        oCkdModel.setProperty("/ui/goEnabled", true);

                        // Keep Invoice Number enabled

                        oCkdModel.setProperty(
                            "/ui/invoiceEnabled",
                            true
                        );

                        // Disable Sales Order

                        oCkdModel.setProperty(
                            "/ui/salesOrderEnabled",
                            false
                        );

                        console.log(
                            "Selected Invoice:",
                            oSelected.InvoiceNo
                        );

                        console.log(
                            "Corresponding Sales Order:",
                            oSelected.SalesOrder
                        );
                    }

                });

                // Set invoice model to dialog

                this._oInvoiceVH.setModel(
                    oView.getModel("invoiceModel"),
                    "invoiceModel"
                );

                // Bind Invoice Number records

                this._oInvoiceVH.bindAggregation(
                    "items",
                    {
                        path: "invoiceModel>/invoices",

                        template: new StandardListItem({

                            title: "{invoiceModel>InvoiceNo}",

                            description:
                                "{invoiceModel>SalesOrder}"

                        }),

                        templateShareable: false
                    }
                );

                oView.addDependent(this._oInvoiceVH);
            }

            // Clear previous search filters

            this._oInvoiceVH
                .getBinding("items")
                .filter([]);

            this._oInvoiceVH.open();
        },

        // =============================================
        // SALES ORDER VALUE HELP
        // =============================================

        onSalesOrderValueHelp: function () {

            var that = this; // NEW LINE

            var oView = this.getView();

            if (!this._oSalesVH) {

                this._oSalesVH = new SelectDialog({

                    title: "Select Sales Order",

                    noDataText: "No Sales Order found",

                    multiSelect: false,

                    // Search Sales Order

                    liveChange: function (oEvent) {

                        var sValue =
                            oEvent.getParameter("value");

                        var oBinding = oEvent
                            .getSource()
                            .getBinding("items");

                        var aFilters = [];

                        if (sValue) {

                            aFilters.push(

                                new Filter(
                                    "SalesOrder",
                                    FilterOperator.Contains,
                                    sValue
                                )

                            );
                        }

                        oBinding.filter(aFilters);
                    },

                    // Select Sales Order

                    confirm: function (oEvent) {

                        var oItem = oEvent.getParameter(
                            "selectedItem"
                        );

                        if (!oItem) {
                            return;
                        }

                        that._resetHeaderDetails();

                        var oSelected = oItem
                            .getBindingContext("invoiceModel")
                            .getObject();

                        var oCkdModel =
                            oView.getModel("ckdModel");

                        // Populate Sales Order

                        oCkdModel.setProperty(
                            "/header/SalesClaim",
                            oSelected.SalesOrder
                        );

                        // Populate corresponding Invoice Number

                        oCkdModel.setProperty(
                            "/header/InvoiceNo",
                            oSelected.InvoiceNo
                        );

                        // Disable Invoice Number

                        oCkdModel.setProperty(
                            "/ui/invoiceEnabled",
                            false
                        );

                        oCkdModel.setProperty("/ui/goEnabled", true);

                        // Keep Sales Order enabled

                        oCkdModel.setProperty(
                            "/ui/salesOrderEnabled",
                            true
                        );

                        console.log(
                            "Selected Sales Order:",
                            oSelected.SalesOrder
                        );
                    }

                });

                // Set invoice model to dialog

                this._oSalesVH.setModel(
                    oView.getModel("invoiceModel"),
                    "invoiceModel"
                );

                // Bind Sales Order records

                this._oSalesVH.bindAggregation(
                    "items",
                    {
                        path: "invoiceModel>/invoices",

                        template: new StandardListItem({

                            title: "{invoiceModel>SalesOrder}",

                            description:
                                "{invoiceModel>InvoiceNo}"

                        }),

                        templateShareable: false
                    }
                );

                oView.addDependent(this._oSalesVH);
            }

            // Clear previous search filters

            this._oSalesVH
                .getBinding("items")
                .filter([]);

            this._oSalesVH.open();
        },

        // =============================================
        // INVOICE NUMBER LIVE CHANGE
        // =============================================

        onInvoiceLiveChange: function (oEvent) {

            var sValue =
                oEvent.getParameter("value");

            var oCkdModel =
                this.getView().getModel("ckdModel");

            // Clear previously associated Sales Order
            // when the Invoice Number is manually edited

            oCkdModel.setProperty(
                "/header/SalesClaim",
                ""
            );

            oCkdModel.setProperty(
                "/ui/salesOrderEnabled",
                true
            );
        },

        // =============================================
        // SALES ORDER LIVE CHANGE
        // =============================================

        onSalesOrderLiveChange: function (oEvent) {

            var sValue =
                oEvent.getParameter("value");

            var oCkdModel =
                this.getView().getModel("ckdModel");

            oCkdModel.setProperty(
                "/header/InvoiceNo",
                ""
            );

            oCkdModel.setProperty(
                "/ui/invoiceEnabled",
                true
            );
        },


        // =============================================
        // GO BUTTON - FETCH HEADER DETAILS
        // =============================================

        onGoPress: async function () {

            var oView = this.getView();

            var oComponent = this.getOwnerComponent();

            var oCkdModel = oView.getModel("ckdModel");

            var oInvoiceModel = oView.getModel("invoiceModel");

            var sInvoiceNo = String(
                oCkdModel.getProperty("/header/InvoiceNo") || ""
            ).trim();

            var sSalesOrder = String(
                oCkdModel.getProperty("/header/SalesClaim") || ""
            ).trim();

            // =========================================
            // VALIDATE INVOICE AND SALES ORDER
            // =========================================

            if (!sInvoiceNo || !sSalesOrder) {

                MessageToast.show(
                    "Please select Invoice Number and Sales Order."
                );

                return;
            }

            var aInvoices =
                oInvoiceModel.getProperty("/invoices") || [];

            var bValid = aInvoices.some(function (oItem) {

                return (
                    String(oItem.InvoiceNo) === sInvoiceNo &&
                    String(oItem.SalesOrder) === sSalesOrder
                );

            });

            if (!bValid) {

                MessageBox.error(
                    "Invalid Invoice Number or Sales Order."
                );

                return;
            }

            oView.setBusy(true);

            // Clear previously loaded header details

            this._resetHeaderDetails();

            try {

                // =====================================
                // GET LOGGED-IN USER EMAIL
                // =====================================

                this.loginEmail =
                    await oComponent.getLoggedInEmail();

                // =====================================
                // FILTER HEADER ITEM SET
                // =====================================

                var aFilters = [

                    new Filter(
                        "Mail",
                        FilterOperator.EQ,
                        this.loginEmail
                    ),

                    new Filter(
                        "InvoiceNo",
                        FilterOperator.EQ,
                        sInvoiceNo
                    ),

                    new Filter(
                        "SalesClaim",
                        FilterOperator.EQ,
                        sSalesOrder
                    )

                ];

                console.log("Email:", this.loginEmail);
                console.log("Invoice Number:", sInvoiceNo);
                console.log("Sales Order:", sSalesOrder);

                // =====================================
                // FETCH HEADER ITEM DATA
                // =====================================

                var aHeaderItems = await this._readV4(

                    oComponent.getModel(),

                    "/HeaderItemSetSet",

                    aFilters

                );

                console.log(
                    "Header Item Response:",
                    aHeaderItems
                );

                // =====================================
                // CHECK RESPONSE
                // =====================================

                if (!aHeaderItems.length) {

                    MessageBox.warning(
                        "No header details found for the selected " +
                        "Invoice Number and Sales Order."
                    );

                    return;
                }

                // Get header details from matching records

                var oHeader = aHeaderItems[0];

                // Verify that matching rows have consistent
                // assembler and country information

                var bConsistent = aHeaderItems.every(function (oRow) {

                    return [
                        "AssemblerId",
                        "AssemblerName",
                        "Country",
                        "CountryCode"
                    ].every(function (sField) {

                        return String(oRow[sField] || "") ===
                            String(oHeader[sField] || "");

                    });

                });

                if (!bConsistent) {

                    MessageBox.error(
                        "Inconsistent assembler details found."
                    );

                    return;
                }

                // =====================================
                // AUTO POPULATE HEADER DETAILS
                // =====================================

                oCkdModel.setProperty(
                    "/header/AssemblerId",
                    oHeader.AssemblerId || ""
                );

                oCkdModel.setProperty(
                    "/header/AssemblerName",
                    oHeader.AssemblerName || ""
                );

                oCkdModel.setProperty(
                    "/header/Country",
                    oHeader.Country || ""
                );

                oCkdModel.setProperty(
                    "/header/CountryCode",
                    oHeader.CountryCode || ""
                );

                oCkdModel.setProperty(
                    "/header/CurrencySd",
                    oHeader.CurrencySd || ""
                );

                // =====================================
                // ENABLE MANUAL DATE SELECTION
                // =====================================

                oCkdModel.setProperty(
                    "/header/ContRecptDate",
                    ""
                );

                oCkdModel.setProperty(
                    "/header/UnpackDate",
                    ""
                );

                // =====================================
                // ENABLE DEPARTMENT AND PLANT SELECTION
                // =====================================

                oCkdModel.setProperty(
                    "/header/Department",
                    ""
                );

                oCkdModel.setProperty(
                    "/header/Plant",
                    ""
                );

                // =====================================
                // ENABLE HEADER FIELDS
                // =====================================

                oCkdModel.setProperty(
                    "/ui/headerFieldsEnabled",
                    true
                );

                // Store backend records separately for
                // future line item dropdown implementation

                // =============================================
// FETCH AVAILABLE CLAIM QUANTITY
// =============================================

var oQuantityResponse = await this._executeAction(
    "getAvailableClaimQuantity",
    {
        Mail: this.loginEmail,
        InvoiceNo: sInvoiceNo,
        SalesClaim: sSalesOrder
    }
);

var aQuantities = oQuantityResponse?.value;

if (!Array.isArray(aQuantities)) {

    throw new Error(
        "Unable to fetch available claim quantities."
    );

}

console.table(aQuantities);

// =============================================
// MERGE QUANTITY DETAILS WITH HEADER ITEM DATA
// =============================================

aHeaderItems = aHeaderItems.map(function (oItem) {

    var oQuantity = aQuantities.find(function (oQty) {

        return (
            oQty.ModelFamily === oItem.ModelFamily &&
            oQty.ModelCode === oItem.ModelCode &&
            oQty.CaseNumber === oItem.CaseNumber
        );

    });

    if (
        !oQuantity ||
        oQuantity.AvailableQty == null ||
        oQuantity.AvailableQty === "" ||
        !Number.isFinite(Number(oQuantity.AvailableQty))
    ) {

        throw new Error(
            "Available quantity not found for " +
            oItem.ModelCode + " / " + oItem.CaseNumber
        );

    }

    return Object.assign({}, oItem, {

        BilledQty: Number(oQuantity.BilledQty),

        ConsumedQty: Number(oQuantity.ConsumedQty),

        AvailableQty: Number(oQuantity.AvailableQty)

    });

});

oCkdModel.setProperty(
    "/headerItemRecords",
    aHeaderItems
);

console.log(
    "Updated Header Items:",
    aHeaderItems
);

                // Create three empty line items

                oCkdModel.setProperty(
                    "/header/Currency",
                    oHeader.Currency || "INR"
                );

                oCkdModel.setProperty(
                    "/modelFamilyList",
                    this._uniqueOptions(aHeaderItems, "ModelFamily")
                );

                // =============================================
                // CHECK EXISTING DRAFT
                // =============================================

                var bDraftExists = await this._loadExistingDraft(
                    sInvoiceNo,
                    sSalesOrder
                );

                // =============================================
                // IF NO DRAFT EXISTS, CREATE THREE EMPTY ROWS
                // =============================================

                if (!bDraftExists) {

                    this._initializeLineItems();

                }

                // Enable footer buttons

                oCkdModel.setProperty(
                    "/ui/actionButtonsEnabled",
                    true
                );

                console.log(
                    "Header Details:",
                    oCkdModel.getProperty("/header")
                );

                MessageToast.show(
                    "Header details loaded successfully."
                );

            } catch (oError) {

                console.error(
                    "Header Item fetching failed:",
                    oError
                );

                this._resetHeaderDetails();

                MessageBox.error(
                    oError.message ||
                    "Unable to retrieve header details."
                );

            } finally {

                oView.setBusy(false);

            }

        },


        // =============================================
        // RESET HEADER DETAILS
        // =============================================

        _resetHeaderDetails: function () {

            var oCkdModel =
                this.getView().getModel("ckdModel");

            [
                "AssemblerId",
                "AssemblerName",
                "Country",
                "CountryCode",
                "CurrencySd",
                "Currency",
                "ContRecptDate",
                "UnpackDate",
                "Department",
                "Plant"

            ].forEach(function (sField) {

                oCkdModel.setProperty(
                    "/header/" + sField,
                    ""
                );

            });

            oCkdModel.setProperty(
                "/headerItemRecords",
                []
            );
            oCkdModel.setProperty("/modelFamilyList", []);
            oCkdModel.setProperty("/draft", {

                exist: false,

                status: "NEW",

                modifiedAt: "",

                message: ""

            });

            oCkdModel.setProperty(
                "/items",
                []
            );

            oCkdModel.setProperty(
                "/ui/headerFieldsEnabled",
                false
            );

            oCkdModel.setProperty(
                "/ui/actionButtonsEnabled",
                false
            );

            ["contRecptDate", "unpackDate"].forEach(function (sId) {

                var oDatePicker = this.byId(sId);

                if (oDatePicker) {
                    oDatePicker.setValueState("None");
                }

            }.bind(this));

        },



        // =============================================
        // REMAINING VIEW HANDLERS
        // NOT IMPLEMENTED IN CURRENT REQUIREMENT
        // =============================================


        // =============================================
        // HEADER DATE VALIDATION
        // =============================================

        onHeaderDateChange: function (oEvent) {

            var oDatePicker = oEvent.getSource();

            var oCkdModel =
                this.getView().getModel("ckdModel");

            var bValid = oEvent.getParameter("valid");

            if (!bValid) {

                oDatePicker.setValueState("Error");

                oDatePicker.setValueStateText(
                    "Please enter a valid date."
                );

                return;
            }

            oDatePicker.setValueState("None");

            var sReceiptDate =
                oCkdModel.getProperty("/header/ContRecptDate");

            var sUnpackDate =
                oCkdModel.getProperty("/header/UnpackDate");

            var oUnpackDatePicker =
                this.byId("unpackDate");

            oUnpackDatePicker.setValueState("None");

            // Unpacking date must not be before receipt date

            if (
                sReceiptDate &&
                sUnpackDate &&
                sUnpackDate < sReceiptDate
            ) {

                oUnpackDatePicker.setValueState("Error");

                oUnpackDatePicker.setValueStateText(
                    "Unpacking Date cannot be before " +
                    "Container Receipt Date."
                );

                oCkdModel.setProperty(
                    "/header/UnpackDate",
                    ""
                );

                MessageToast.show(
                    "Please select a valid Unpacking Date."
                );

            }

        },


        // =============================================
        // INITIALIZE THREE EMPTY LINE ITEMS
        // =============================================

        _initializeLineItems: function () {

            var oCkdModel =
                this.getView().getModel("ckdModel");

            var aItems = [];

            for (var i = 0; i < 3; i++) {

                aItems.push(
                    this._createEmptyItem()
                );

            }

            oCkdModel.setProperty(
                "/items",
                aItems
            );

            console.log(
                "Initial Line Items:",
                aItems
            );

        },
        _generateUniqueId: function (sPrefix) {

    if (!this._numberRanges) {

        this._numberRanges = {
            ITM: 0,
            IMG: 0,
            VID: 0
        };

    }

    if (this._numberRanges[sPrefix] === undefined) {

        this._numberRanges[sPrefix] = 0;

    }

    // Increment number

    this._numberRanges[sPrefix]++;

    // Generate six-digit number

    var sNumber = String(
        this._numberRanges[sPrefix]
    ).padStart(6, "0");

    return sPrefix + sNumber;

},


        // =============================================
        // CREATE EMPTY LINE ITEM
        // =============================================

        _createEmptyItem: function () {

            return {

                RowId: this._generateUniqueId("ITM"),
                ItemNo: "",

                // Model Details

                ModelFamily: "",
                ModelGroup: "",
                ModelCode: "",
                ModelDesc: "",

                PartNumberInput: "",
                PartNumberState: "None",
                PartNumberStateText: "",

                // Case and HU Details

                CaseNumber: "",
                HuNumber: "",

                // Quantity Details

                BilledQty: "",
ConsumedQty: "",
AvailableQty: "",
ClaimQty: "",
                ClaimQtyState: "None",
                ClaimQtyStateText: "",
                ApprvdQty: "",
                DispatchQty: "",
                AcknldgQty: "",

                // Defect Details

                PartCond: "",
                PackagingCond: "",
                NatureDefect: "",
                ReplRework: "",
                DefectType: "",
                Ownership: "",
                OwnershipName: "",
                Remarks: "",

                // Default UOM

                Uom: "NOS",

                // Row Specific Dropdown Lists

                ModelCodeList: [],
                ModelDescList: [],
                CaseNumberList: [],
                HuNumberList: [],

                // Field Enablement

                PartEnabled: false,
                PartSelected: false,
                CaseEnabled: false,
                HuEnabled: false,

                // Media Details

                Images: [],
                Video: null

            };

        },



        // =============================================
        // ADD NEW LINE ITEM
        // =============================================

        onAddRow: function () {

            var oCkdModel =
                this.getView().getModel("ckdModel");

            if (!oCkdModel.getProperty(
                "/ui/headerFieldsEnabled"
            )) {

                MessageToast.show(
                    "Please select Invoice and Sales Order and click Go."
                );

                return;
            }

            var aItems =
                oCkdModel.getProperty("/items") || [];

            oCkdModel.setProperty(
                "/items",
                aItems.concat(this._createEmptyItem())
            );

        },


        // =============================================
        // REMOVE LINE ITEM
        // =============================================


        // =============================================
        // REMOVE SELECTED LINE ITEMS
        // =============================================

        onRemoveRow: function () {

            var oCkdModel = this.getView().getModel("ckdModel");

            var oTable = this.byId("itemTable");

            var aSelectedItems = oTable.getSelectedItems();

            // Validate selection

            if (!aSelectedItems.length) {

                MessageToast.show(
                    "Please select the rows to remove."
                );

                return;
            }

            // Get existing line items

            var aItems = oCkdModel.getProperty("/items") || [];

            // Get selected row paths

            var aSelectedPaths = aSelectedItems.map(function (oItem) {

                return oItem
                    .getBindingContext("ckdModel")
                    .getPath();

            });

            // Remove selected rows only

            var aUpdatedItems = aItems.filter(function (oItem, iIndex) {

                return !aSelectedPaths.includes("/items/" + iIndex);

            });

            // Maintain at least one empty row

            if (aUpdatedItems.length === 0) {

                aUpdatedItems.push(this._createEmptyItem());

            }

            // Clear selected checkboxes

            oTable.removeSelections(true);

            // Update line items

            oCkdModel.setProperty("/items", aUpdatedItems);

            MessageToast.show(
                aSelectedItems.length + " row(s) removed successfully."
            );

            console.log("Removed Rows:", aSelectedPaths);
            console.log("Remaining Rows:", aUpdatedItems);

        },


        _uniqueOptions: function (aRows, sField) {
            return Array.from(new Map(aRows.filter(r => r[sField]).map(r => [r[sField], {
                key: r[sField], text: r[sField], addtext: r.ModelDesc || ""
            }])).values());
        },

        _lineContext: function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext("ckdModel");
            return { model: oContext.getModel(), path: oContext.getPath(), row: oContext.getObject() };
        },

        _updateLine: function (c, values) {
            Object.keys(values).forEach(k => c.model.setProperty(c.path + "/" + k, values[k]));
        },

        _lineRecords: function (c) {
            return (c.model.getProperty("/headerItemRecords") || []).filter(r => r.ModelFamily === c.row.ModelFamily);
        },

        onModelFamilyChange: function (oEvent) {

            var c = this._lineContext(oEvent);

            var sFamily =
                oEvent.getSource().getSelectedKey();

            var rows = (
                c.model.getProperty("/headerItemRecords") || []
            ).filter(function (r) {

                return r.ModelFamily === sFamily;

            });

            this._updateLine(c, {

                ModelFamily: sFamily,

                ModelGroup: rows.length
                    ? rows[0].ModelGroup
                    : "",

                PartNumberInput: "",
                ModelCode: "",
                ModelDesc: "",

                CaseNumber: "",
                HuNumber: "",

                BilledQty: "",
ConsumedQty: "",
AvailableQty: "",
ClaimQty: "",

                Uom: "NOS",

                // Show ALL Part Numbers

                ModelCodeList:
                    this._uniqueOptions(rows, "ModelCode"),

                CaseNumberList: [],
                HuNumberList: [],

                PartEnabled: !!rows.length,
                PartSelected: false,
                CaseEnabled: false,
                HuEnabled: false,

                PartNumberState: "None",
                PartNumberStateText: "",

                ClaimQtyState: "None",
                ClaimQtyStateText: ""

            });

        },

        onPartNumberSelectionChange: function (oEvent) {

            var oItem = oEvent.getParameter("selectedItem");

            var sKey = oItem
                ? oItem.getKey()
                : "";

            this._selectPart(oEvent, sKey);

        },

        onPartNumberChange: function (oEvent) {

            var oSource = oEvent.getSource();

            var oItem = oSource.getSelectedItem();

            var sValue = oSource.getValue().trim();

            var sKey = oItem &&
                sValue === oItem.getText()
                ? oItem.getKey()
                : "";

            this._selectPart(oEvent, sKey);

            // Validate manually entered invalid Part Number

            if (sValue && !sKey) {

                var c = this._lineContext(oEvent);

                this._updateLine(c, {

                    PartNumberState: "Error",

                    PartNumberStateText:
                        "Please select a valid Part Number."

                });

                oSource.setValue(sValue);

            }

        },

        _selectPart: function (oEvent, key) {

            var c = this._lineContext(oEvent);

            var aItems =
                c.model.getProperty("/items") || [];

            // Check duplicate Part Number in other rows

            var iDuplicateIndex = aItems.findIndex(
                function (oItem, iIndex) {

                    return (
                        "/items/" + iIndex !== c.path &&
                        !!key &&
                        oItem.ModelCode === key
                    );

                }
            );

            // Find matching HeaderItemSet records

            var rows = this._lineRecords(c).filter(
                function (oRow) {

                    return oRow.ModelCode === key;

                }
            );

            var bDuplicate = iDuplicateIndex !== -1;

            var bValid = rows.length > 0 && !bDuplicate;

            var sError = "";

            // Duplicate Part Number validation

            if (bDuplicate) {

                sError =
                    "Part Number " + key +
                    " is already selected in Row " +
                    (iDuplicateIndex + 1) + ".";

            } else if (key && !rows.length) {

                sError = "Please select a valid Part Number.";

            }

            // Avoid resetting existing details
            // when the same valid part is selected

            if (
                bValid &&
                c.row.ModelCode === key &&
                c.row.PartSelected
            ) {

                this._updateLine(c, {
                    PartNumberInput: key,
                    PartNumberState: "None",
                    PartNumberStateText: ""
                });

                return;

            }

            this._updateLine(c, {

                // Retain displayed selection

                PartNumberInput: key,

                // Accept only valid, non-duplicate Part Number

                ModelCode: bValid ? key : "",

                ModelDesc: bValid
                    ? rows[0].ModelDesc
                    : "",

                // Reset dependent fields

                CaseNumber: "",
                HuNumber: "",

                BilledQty: "",
ConsumedQty: "",
AvailableQty: "",
ClaimQty: "",

                Uom: "NOS",

                CaseNumberList: bValid
                    ? this._uniqueOptions(rows, "CaseNumber")
                    : [],

                HuNumberList: [],

                PartSelected: bValid,
                CaseEnabled: bValid,
                HuEnabled: false,

                // Part Number validation

                PartNumberState: sError ? "Error" : "None",

                PartNumberStateText: sError,

                // Reset quantity validation

                ClaimQtyState: "None",
                ClaimQtyStateText: ""

            });

        },

        onCaseNumberChange: function (oEvent) {

            var c = this._lineContext(oEvent);

            var key = oEvent.getSource().getSelectedKey();

            var row = this._lineRecords(c).find(r =>

                r.ModelCode === c.row.ModelCode &&
                r.CaseNumber === key

            );

            this._updateLine(c, {

                CaseNumber: row ? key : "",

                HuNumber: row ? row.HuNumber : "",

                BilledQty: row ? row.BilledQty : "",

                Uom: row ? row.Uom : "NOS",

                ClaimQty: "",

                ConsumedQty: row ? (row.ConsumedQty ?? "") : "",

        AvailableQty: row ? (row.AvailableQty ?? "") : "",
                ClaimQtyState: "None",

                ClaimQtyStateText: ""

            });

        },

        onClaimQtyChange: function (oEvent) {

            var c = this._lineContext(oEvent);
            var oInput = oEvent.getSource();

            var sValue = String(
                oEvent.getParameter("value") ?? oInput.getValue()
            ).trim();

            var nClaimQty = Number(sValue);
            var nBilledQty = Number(c.row.BilledQty);
            var nAvailableQty = Number(c.row.AvailableQty);

            var sError = "";

            // Validate Case Number

            if (!c.row.CaseNumber) {

                sError = "Please select Case Number first.";

            }

            // Validate Billed Quantity

            else if (
                !Number.isFinite(nBilledQty) ||
                nBilledQty <= 0
            ) {

                sError = "Invalid Billed Quantity.";

            }

            // Validate empty quantity

            else if (sValue === "") {

                sError = "Please enter Claim Quantity.";

            }

            // Validate positive quantity

            else if (
                !Number.isFinite(nClaimQty) ||
                nClaimQty <= 0
            ) {

                sError = "Claim Quantity must be greater than zero.";

            }

            // Validate maximum billed quantity

            else if (
    c.row.AvailableQty === "" ||
    c.row.AvailableQty == null ||
    !Number.isFinite(nAvailableQty)
) {

    sError = "Unable to determine Available Claim Quantity.";

}

else if (nClaimQty > nAvailableQty) {

    sError =
        "Claim Quantity cannot exceed Available Quantity (" +
        nAvailableQty + ").";

}

            // Validate whole number for NOS

            else if (
                c.row.Uom === "NOS" &&
                !Number.isInteger(nClaimQty)
            ) {

                sError = "Please enter a whole number.";

            }

            // Preserve the entered quantity
            // Do not clear invalid values

            this._updateLine(c, {

                ClaimQty: sValue,

                ClaimQtyState: sError ? "Error" : "None",

                ClaimQtyStateText: sError

            });

        },

        _executeAction: async function (sAction, oParameters) {

            var oModel = this.getOwnerComponent().getModel();

            var oBinding = oModel.bindContext(
                "/" + sAction + "(...)"
            );

            try {

                Object.keys(oParameters || {}).forEach(function (sKey) {

                    oBinding.setParameter(
                        sKey,
                        oParameters[sKey]
                    );

                });

                await oBinding.execute("$direct");

                var oContext = oBinding.getBoundContext();

                return oContext
                    ? oContext.getObject()
                    : null;

            } finally {

                oBinding.destroy();

            }

        },

        onOwnershipChange: function () { },

        // =============================================
        // ROW SPECIFIC IMAGE AND VIDEO UPLOAD
        // =============================================

        onMediaUpload: async function (oEvent) {

            var oUploader = oEvent.getSource();

            var oContext = oUploader.getBindingContext("ckdModel");

            if (!oContext) {

                MessageBox.error("Unable to identify the line item.");

                return;

            }

            var oModel = oContext.getModel();

            var sPath = oContext.getPath();

            var oRow = oContext.getObject();

            var sRowId = oRow.RowId;
            var aCurrentItems = oModel.getProperty("/items") || [];

var aMatchingRows = aCurrentItems.filter(function (oItem) {
    return oItem.RowId === sRowId;
});

if (!sRowId || aMatchingRows.length !== 1) {

    MessageBox.error(
        "Unable to uniquely identify the selected line item."
    );

    return;

}

            var aFiles = Array.from(
                oEvent.getParameter("files") || []
            );

            if (!aFiles.length) {
                return;
            }

            // =============================================
            // ALLOWED FILE TYPES
            // =============================================

            var aAllowedImages = [
                "image/jpeg",
                "image/png",
                "image/webp"
            ];

            var aAllowedVideos = [
                "video/mp4",
                "video/webm"
            ];

            // Local development limits

            var MAX_IMAGE_SIZE = 2 * 1024 * 1024;

            var MAX_VIDEO_SIZE = 5 * 1024 * 1024;

            var MAX_IMAGES = 5;

            var aImages = (
                oModel.getProperty(sPath + "/Images") || []
            ).slice();

            var oVideo = oModel.getProperty(
                sPath + "/Video"
            );

            var aErrors = [];

            var iUploaded = 0;

            this.getView().setBusy(true);

            try {

                for (var oFile of aFiles) {

                    // =====================================
                    // IMAGE UPLOAD
                    // =====================================

                    if (aAllowedImages.includes(oFile.type)) {

                        if (oFile.size > MAX_IMAGE_SIZE) {

                            aErrors.push(
                                oFile.name + ": Image exceeds 2 MB."
                            );

                            continue;

                        }

                        if (aImages.length >= MAX_IMAGES) {

                            aErrors.push(
                                "Maximum 5 images allowed per line item."
                            );

                            continue;

                        }

                        // Prevent duplicate file selection

                        var bDuplicate = aImages.some(function (oImage) {

                            return (
                                oImage.fileName === oFile.name &&
                                oImage.fileSize === oFile.size
                            );

                        });

                        if (bDuplicate) {

                            aErrors.push(
                                oFile.name + " is already attached."
                            );

                            continue;

                        }

                        var oImageData = await this._readMediaFile(
                            oFile
                        );

                        aImages.push(oImageData);

                        iUploaded++;

                    }

                    // =====================================
                    // VIDEO UPLOAD
                    // =====================================

                    else if (aAllowedVideos.includes(oFile.type)) {

                        if (oFile.size > MAX_VIDEO_SIZE) {

                            aErrors.push(
                                oFile.name + ": Video exceeds 5 MB."
                            );

                            continue;

                        }

                        if (oVideo) {

                            aErrors.push(
                                "Only one video is allowed per line item."
                            );

                            continue;

                        }

                        oVideo = await this._readMediaFile(
                            oFile
                        );

                        iUploaded++;

                    }

                    // =====================================
                    // INVALID FILE TYPE
                    // =====================================

                    else {

                        aErrors.push(
                            oFile.name + ": Unsupported file format."
                        );

                    }

                }

                // =============================================
                // FIND THE SAME ROW USING UNIQUE ROW ID
                // =============================================

                var aItems = oModel.getProperty("/items") || [];

                var iRowIndex = aItems.findIndex(function (oItem) {

                    return oItem.RowId === sRowId;

                });

                if (iRowIndex === -1) {

                    throw new Error(
                        "The selected line item no longer exists."
                    );

                }

                var sCurrentPath = "/items/" + iRowIndex;

                // =============================================
                // UPDATE ONLY THE SELECTED ROW
                // =============================================

                oModel.setProperty(

                    sCurrentPath + "/Images",

                    aImages

                );

                oModel.setProperty(

                    sCurrentPath + "/Video",

                    oVideo

                );

                if (iUploaded > 0) {

                    MessageToast.show(

                        iUploaded + " attachment(s) added successfully."

                    );

                }

                if (aErrors.length) {

                    MessageBox.warning(
                        aErrors.join("\n")
                    );

                }

                console.log(
                    "Uploaded Row:",
                    iRowIndex + 1
                );

                console.log(
                    "Row ID:",
                    sRowId
                );

                console.log(
                    "Images:",
                    aImages
                );

                console.log(
                    "Video:",
                    oVideo
                );

            } catch (oError) {

                console.error("Media upload failed:", oError);

                MessageBox.error(

                    oError.message ||
                    "Unable to attach selected files."

                );

            } finally {

                oUploader.clear();

                this.getView().setBusy(false);

            }

        },

        // =============================================
        // PREVIEW ALL IMAGES OF SELECTED LINE ITEM
        // =============================================

        onImagePreviewAll: function (oEvent) {

            var oContext = oEvent.getSource()
                .getBindingContext("ckdModel");

            if (!oContext) {
                return;
            }

            var oModel = oContext.getModel();

            var oRow = oContext.getObject();

            var sRowId = oRow.RowId;

            var aImages = oRow.Images || [];

            if (!aImages.length) {

                MessageToast.show("No images available.");

                return;

            }

            var oContainer = new VBox({

                width: "100%",

                alignItems: "Center"

            });

            var oDialog = new Dialog({

                title: "Images - " + (
                    oRow.ModelCode || "Line Item"
                ),

                contentWidth: "700px",

                contentHeight: "500px",

                stretchOnPhone: true,

                verticalScrolling: true,

                content: [oContainer],

                endButton: new Button({

                    text: "Close",

                    press: function () {

                        oDialog.close();

                    }

                }),

                afterClose: function () {

                    oDialog.destroy();

                }

            });

            // =============================================
            // DISPLAY ALL IMAGES OF SELECTED ROW
            // =============================================

            aImages.forEach(function (oImage, iIndex) {

                var oImageBox = new VBox({

                    width: "100%",

                    alignItems: "Center",

                    items: [

                        new Text({

                            text: "Image " + (iIndex + 1) +
                                " - " + oImage.fileName

                        }).addStyleClass("sapUiSmallMargin"),

                        new Image({

                            src: oImage.src,

                            width: "100%",

                            densityAware: false,

                            decorative: false

                        }),

                        new Button({

                            text: "Remove Image",

                            icon: "sap-icon://delete",

                            type: "Reject",

                            press: function () {

                                var aItems = oModel.getProperty(
                                    "/items"
                                ) || [];

                                var iRowIndex = aItems.findIndex(
                                    function (oItem) {

                                        return oItem.RowId === sRowId;

                                    }
                                );

                                if (iRowIndex === -1) {
                                    return;
                                }

                                var sImagePath =
                                    "/items/" + iRowIndex + "/Images";

                                var aUpdatedImages = (
                                    oModel.getProperty(sImagePath) || []
                                ).filter(function (oAttachment) {

                                    return oAttachment.AttachmentId !==
                                        oImage.AttachmentId;

                                });

                                oModel.setProperty(

                                    sImagePath,

                                    aUpdatedImages

                                );

                                oContainer.removeItem(oImageBox);

                                oImageBox.destroy();

                                MessageToast.show(
                                    "Image removed successfully."
                                );

                                if (!aUpdatedImages.length) {

                                    oDialog.close();

                                }

                            }

                        }).addStyleClass("sapUiSmallMargin")

                    ]

                }).addStyleClass("sapUiSmallMarginBottom");

                oContainer.addItem(oImageBox);

            });

            this.getView().addDependent(oDialog);

            oDialog.open();

        },

        // =============================================
        // PREVIEW VIDEO OF SELECTED LINE ITEM
        // =============================================

        onVideoPreview: function (oEvent) {

            var oContext = oEvent.getSource()
                .getBindingContext("ckdModel");

            if (!oContext) {
                return;
            }

            var oRow = oContext.getObject();

            var oVideo = oRow.Video;

            if (!oVideo || !oVideo.src) {

                MessageToast.show("No video available.");

                return;

            }

            // Allow only supported video data URLs

            if (!/^data:video\/(mp4|webm);base64,[A-Za-z0-9+/=]+$/
                .test(oVideo.src)) {

                MessageBox.error("Invalid video data.");

                return;

            }

            var oVideoControl = new HTML({

                sanitizeContent: false

            });

            oVideoControl.setContent(

                '<video controls playsinline ' +

                'style="width:100%;max-height:450px;">' +

                '<source src="' + oVideo.src + '">' +

                'Your browser does not support video playback.' +

                '</video>'

            );

            var oDialog = new Dialog({

                title: "Video - " + (
                    oRow.ModelCode || "Line Item"
                ),

                contentWidth: "750px",

                stretchOnPhone: true,

                content: [oVideoControl],

                endButton: new Button({

                    text: "Close",

                    press: function () {

                        oDialog.close();

                    }

                }),

                afterClose: function () {

                    oDialog.destroy();

                }

            });

            this.getView().addDependent(oDialog);

            oDialog.open();

        },

        onRemoveVideo: function (oEvent) {

            var oContext = oEvent.getSource()
                .getBindingContext("ckdModel");

            if (!oContext) {
                return;
            }

            var oModel = oContext.getModel();

            var sPath = oContext.getPath();

            oModel.setProperty(

                sPath + "/Video",

                null

            );

            MessageToast.show(
                "Video removed successfully."
            );

        },

        onClosePreview: function () {

            var oDialog = this.byId("imagePreviewDialog");

            if (oDialog) {
                oDialog.close();
            }
        },

        getFirstImage: function (aImages) {

            return aImages && aImages.length
                ? aImages[0].src || ""
                : "";
        },

        getRemainingCount: function (aImages) {

            return aImages && aImages.length > 1
                ? "+" + (aImages.length - 1)
                : "";
        },

        onSaveAsDraft: async function () {

            var oView = this.getView();

            var oModel = oView.getModel("ckdModel");

            var oHeader = oModel.getProperty("/header");

            var aItems = oModel.getProperty("/items") || [];

            // Validate invoice selection

            if (
                !oHeader.InvoiceNo ||
                !oHeader.SalesClaim ||
                !oModel.getProperty("/ui/headerFieldsEnabled")
            ) {

                MessageBox.warning(
                    "Please select Invoice Number and Sales Order."
                );

                return;

            }

            oView.setBusy(true);

            try {

                // Get logged-in email from Component.js

                var sEmail = await this.getOwnerComponent()
                    .getLoggedInEmail();

                // =============================================
                // SAVE ALL HEADER FIELD VALUES
                // =============================================

                var oDraftHeader = JSON.parse(
                    JSON.stringify(oHeader)
                );

                // =============================================
                // SAVE ALL LINE ITEM FIELD VALUES
                // =============================================

                var aDraftItems = aItems.map(function (oItem) {

                    var oDraftItem = JSON.parse(
                        JSON.stringify(oItem)
                    );

                    // Dropdown lists will be rebuilt from HeaderItemSet

                    delete oDraftItem.ModelCodeList;
                    delete oDraftItem.ModelDescList;
                    delete oDraftItem.CaseNumberList;
                    delete oDraftItem.HuNumberList;

                    // Field enablement will also be rebuilt

                    delete oDraftItem.PartEnabled;
                    delete oDraftItem.PartSelected;
                    delete oDraftItem.CaseEnabled;
                    delete oDraftItem.HuEnabled;

                    return oDraftItem;

                });

                // =============================================
                // CALL CAP SAVE DRAFT ACTION
                // =============================================

                var oResult = await this._executeAction(

                    "saveQPRDraft",

                    {

                        Mail: sEmail,

                        InvoiceNo: oHeader.InvoiceNo,

                        SalesClaim: oHeader.SalesClaim,

                        HeaderData: JSON.stringify(oDraftHeader),

                        ItemData: JSON.stringify(aDraftItems)

                    }

                );

                if (!oResult || oResult.value !== true) {

                    throw new Error(
                        "Draft could not be saved."
                    );

                }

                // =============================================
                // UPDATE DRAFT STATUS
                // =============================================

                oModel.setProperty("/draft", {

                    exist: true,

                    status: "DRAFT",

                    modifiedAt: new Date().toISOString(),

                    message: ""

                });
                MessageToast.show("Draft saved successfully.", {
                    duration: 3000
                });

                await this._refreshRequestScreen();
                console.log("Draft Header:", oDraftHeader);

                console.log("Draft Items:", aDraftItems);

            } catch (oError) {

                console.error("Draft saving failed:", oError);

                MessageBox.error(

                    oError.message ||
                    "Unable to save draft."

                );

            } finally {

                oView.setBusy(false);

            }

        },

        _refreshRequestScreen: async function () {

            var oView = this.getView();

            var oModel = oView.getModel("ckdModel");

            // Reset header details and line items
            this._resetHeaderDetails();

            // Clear Invoice Number
            oModel.setProperty("/header/InvoiceNo", "");

            // Clear Sales Order
            oModel.setProperty("/header/SalesClaim", "");

            // Disable Go button
            oModel.setProperty("/ui/goEnabled", false);

            // Disable header fields
            oModel.setProperty("/ui/headerFieldsEnabled", false);

            // Disable footer action buttons
            oModel.setProperty("/ui/actionButtonsEnabled", false);

            // Clear table row selections
            var oTable = this.byId("itemTable");

            if (oTable) {
                oTable.removeSelections(true);
            }

            // Reload email-based Invoice and Sales Order
            await this._loadSalesInvoices();

        },

        _loadExistingDraft: async function (
            sInvoiceNo,
            sSalesOrder
        ) {

            var oModel = this.getView().getModel("ckdModel");

            var sEmail = await this.getOwnerComponent()
                .getLoggedInEmail();

            // =============================================
            // FETCH DRAFT FROM DATABASE
            // =============================================

            var oDraft = await this._executeAction(

                "getQPRDraft",

                {

                    Mail: sEmail,

                    InvoiceNo: sInvoiceNo,

                    SalesClaim: sSalesOrder

                }

            );

            // Invalid backend response

            if (!oDraft || typeof oDraft.exist !== "boolean") {

                throw new Error(
                    "Unable to verify existing draft."
                );

            }

            // =============================================
            // NO EXISTING DRAFT
            // =============================================

            if (!oDraft.exist) {

                oModel.setProperty("/draft", {

                    exist: false,

                    status: "NEW",

                    modifiedAt: "",

                    message: ""

                });

                return false;

            }

            // =============================================
            // PARSE SAVED DRAFT DATA
            // =============================================

            var oSavedHeader = JSON.parse(
                oDraft.HeaderData
            );

            var aSavedItems = JSON.parse(
                oDraft.ItemData
            );

            if (
                !oSavedHeader ||
                !Array.isArray(aSavedItems)
            ) {

                throw new Error("Invalid saved draft data.");

            }

            // =============================================
            // RESTORE MANUALLY ENTERED HEADER VALUES
            // =============================================

            [

                "ContRecptDate",

                "UnpackDate",

                "Department",

                "Plant"

            ].forEach(function (sField) {

                oModel.setProperty(

                    "/header/" + sField,

                    oSavedHeader[sField] ?? ""

                );

            });

            // =============================================
            // RESTORE SAVED LINE ITEMS
            // =============================================

            this._restoreDraftLineItems(aSavedItems);

            // =============================================
            // UPDATE DRAFT STATUS
            // =============================================

            oModel.setProperty("/draft", {

                exist: true,

                status: "DRAFT",

                modifiedAt: oDraft.ModifiedAt || "",

                message: "Existing draft loaded successfully."

            });

            console.log("Existing Draft:", oDraft);

            console.log("Restored Header:", oSavedHeader);

            console.log("Restored Items:", aSavedItems);

            return true;

        },

        _restoreDraftLineItems: function (aSavedItems) {

    this._syncNumberRanges(aSavedItems);

    var oUsedRowIds = new Set();

            var oModel = this.getView().getModel("ckdModel");

            var aRecords =
                oModel.getProperty("/headerItemRecords") || [];

            var oUsedParts = new Set();

            var aRestoredItems = aSavedItems.map(function (oSavedItem) {

                // Merge saved values with existing empty item structure

                var oItem = Object.assign(

                    this._createEmptyItem(),

                    oSavedItem

                );
                // Validate and maintain unique line item IDs

if (
    !/^ITM\d{6,}$/.test(oItem.RowId || "") ||
    oUsedRowIds.has(oItem.RowId)
) {
    oItem.RowId = this._generateUniqueId("ITM");
}

oUsedRowIds.add(oItem.RowId);

                // =============================================
                // RESTORE MODEL FAMILY AND MODEL GROUP
                // =============================================

                var aFamilyRecords = aRecords.filter(function (r) {

                    return r.ModelFamily === oItem.ModelFamily;

                });

                oItem.ModelGroup = aFamilyRecords.length

                    ? aFamilyRecords[0].ModelGroup

                    : "";

                // =============================================
                // RESTORE PART NUMBER DROPDOWN
                // =============================================

                oItem.ModelCodeList = this._uniqueOptions(

                    aFamilyRecords,

                    "ModelCode"

                );

                oItem.PartEnabled = aFamilyRecords.length > 0;

                // =============================================
                // RESTORE SELECTED PART NUMBER
                // =============================================

                var sPartNumber =

                    oItem.PartNumberInput ||

                    oItem.ModelCode ||

                    "";

                var aPartRecords = aFamilyRecords.filter(function (r) {

                    return r.ModelCode === sPartNumber;

                });

                // Duplicate part number validation

                var bDuplicate =

                    !!sPartNumber &&

                    oUsedParts.has(sPartNumber);

                var bValidPart =

                    aPartRecords.length > 0 &&

                    !bDuplicate;

                oItem.PartNumberInput = sPartNumber;

                oItem.ModelCode = bValidPart

                    ? sPartNumber

                    : "";

                oItem.ModelDesc = bValidPart

                    ? aPartRecords[0].ModelDesc

                    : "";

                oItem.PartSelected = bValidPart;

                oItem.CaseEnabled = bValidPart;

                oItem.PartNumberState =

                    sPartNumber && !bValidPart

                        ? "Error"

                        : "None";

                oItem.PartNumberStateText = bDuplicate

                    ? "Part Number is already selected in another row."

                    : sPartNumber && !bValidPart

                        ? "Please select a valid Part Number."

                        : "";

                if (bValidPart) {

                    oUsedParts.add(sPartNumber);

                }

                // =============================================
                // RESTORE CASE NUMBER DROPDOWN
                // =============================================

                oItem.CaseNumberList = bValidPart

                    ? this._uniqueOptions(

                        aPartRecords,

                        "CaseNumber"

                    )

                    : [];

                // =============================================
                // RESTORE SELECTED CASE NUMBER
                // =============================================

                var oCase = bValidPart

                    ? aPartRecords.find(function (r) {

                        return r.CaseNumber === oItem.CaseNumber;

                    })

                    : null;

                oItem.CaseNumber = oCase

                    ? oCase.CaseNumber

                    : "";

                // =============================================
                // RESTORE HU NUMBER AND BILLED QUANTITY
                // =============================================

                oItem.HuNumber = oCase

                    ? oCase.HuNumber

                    : "";

                oItem.BilledQty = oCase

                    ? oCase.BilledQty

                    : "";

                oItem.Uom = oCase

                    ? oCase.Uom || "NOS"

                    : "NOS";

                oItem.HuEnabled = false;

                // =============================================
                // RESTORE CLAIM QUANTITY VALIDATION
                // =============================================

                var sQty = String(
                    oItem.ClaimQty ?? ""
                ).trim();

                var nClaimQty = Number(sQty);

                var nBilledQty = Number(oItem.BilledQty);
                var nAvailableQty = Number(oItem.AvailableQty);

                var sError = "";

                if (sQty !== "") {

                    if (!oCase) {

                        sError = "Please select Case Number first.";

                    } else if (
                        !Number.isFinite(nBilledQty) ||
                        nBilledQty <= 0
                    ) {

                        sError = "Invalid Billed Quantity.";

                    } else if (
                        !Number.isFinite(nClaimQty) ||
                        nClaimQty <= 0
                    ) {

                        sError =
                            "Claim Quantity must be greater than zero.";

                    } else if (nClaimQty > nBilledQty) {

                        sError =

                            "Claim Quantity cannot exceed Billed Quantity (" +

                            nBilledQty + ").";

                    } else if (
                        oItem.Uom === "NOS" &&
                        !Number.isInteger(nClaimQty)
                    ) {

                        sError = "Please enter a whole number.";

                    }

                }

                oItem.ClaimQtyState = sError

                    ? "Error"

                    : "None";

                oItem.ClaimQtyStateText = sError;

                return oItem;

            }.bind(this));

            // =============================================
            // RESTORE ALL SAVED ROWS
            // =============================================

            oModel.setProperty(

                "/items",

                aRestoredItems.length

                    ? aRestoredItems

                    : [this._createEmptyItem()]

            );

        },

        _isEmptyValue: function (vValue) {

    return (
        vValue === null ||
        vValue === undefined ||
        String(vValue).trim() === ""
    );

},

_validateHeaderFields: function () {

    var oModel = this.getView().getModel("ckdModel");

    var oHeader = oModel.getProperty("/header");

    var aErrors = [];

    var aMandatoryFields = [
        { field: "InvoiceNo", label: "Invoice Number" },
        { field: "SalesClaim", label: "Sales Order" },
        { field: "ContRecptDate", label: "Container Receipt Date" },
        { field: "UnpackDate", label: "Unpacking Date" },
        { field: "AssemblerId", label: "Assembler ID" },
        { field: "AssemblerName", label: "Assembler Name" },
        { field: "Country", label: "Country" },
        { field: "CountryCode", label: "Country Code" },
        { field: "Department", label: "Department" },
        { field: "Plant", label: "Plant" },
        { field: "Currency", label: "Currency" },
        { field: "CurrencySd", label: "SD Currency" }
    ];

    aMandatoryFields.forEach(function (oField) {

        if (this._isEmptyValue(oHeader[oField.field])) {

            aErrors.push(oField.label + " is mandatory.");

        }

    }.bind(this));

    // Validate date fields

    var aDateFields = [
        {
            id: "contRecptDate",
            field: "ContRecptDate",
            label: "Container Receipt Date"
        },
        {
            id: "unpackDate",
            field: "UnpackDate",
            label: "Unpacking Date"
        }
    ];

    aDateFields.forEach(function (oField) {

        var oDatePicker = this.byId(oField.id);

        var sValue = oHeader[oField.field];

        var oDate = oDatePicker
            ? oDatePicker.getDateValue()
            : null;

        if (
            this._isEmptyValue(sValue) ||
            !oDate ||
            !Number.isFinite(oDate.getTime()) ||
            oDatePicker.getValueState() === "Error"
        ) {

            aErrors.push(
                "Please enter a valid " + oField.label + "."
            );

            if (oDatePicker) {

                oDatePicker.setValueState("Error");

                oDatePicker.setValueStateText(
                    "Please enter a valid " + oField.label
                );

            }

        } else {

            var oToday = new Date();

            oToday.setHours(23, 59, 59, 999);

            if (oDate > oToday) {

                aErrors.push(
                    oField.label + " cannot be a future date."
                );

            }

        }

    }.bind(this));

    // Validate receipt and unpacking date sequence

    if (
        oHeader.ContRecptDate &&
        oHeader.UnpackDate &&
        oHeader.UnpackDate < oHeader.ContRecptDate
    ) {

        aErrors.push(
            "Unpacking Date cannot be before Container Receipt Date."
        );

        this.byId("unpackDate").setValueState("Error");

    }

    return Array.from(new Set(aErrors));

},

_validateSelectedLineItems: function (aSelectedContexts) {

    var aErrors = [];

    var oModel = this.getView().getModel("ckdModel");

    var aHeaderRecords =
        oModel.getProperty("/headerItemRecords") || [];

    var oUsedParts = new Set();

    var oUsedRowIds = new Set();

    var aMandatoryFields = [

        { field: "ModelFamily", label: "Model Family" },
        { field: "ModelGroup", label: "Model Group" },
        { field: "ModelCode", label: "Part Number" },
        { field: "ModelDesc", label: "Part Description" },
        { field: "CaseNumber", label: "Case Number" },
        { field: "HuNumber", label: "HU Number" },
        { field: "BilledQty", label: "Billed Quantity" },
        { field: "ClaimQty", label: "Claim Quantity" },
        { field: "PartCond", label: "Part Condition" },
        { field: "PackagingCond", label: "Packaging Condition" },
        { field: "NatureDefect", label: "Nature of Defect" },
        { field: "ReplRework", label: "Replacement / Rework" },
        { field: "Ownership", label: "Ownership" },
        { field: "Uom", label: "UOM" }

    ];

    aSelectedContexts.forEach(function (oContext) {

        var oItem = oContext.getObject();

        var sPath = oContext.getPath();

        var iRowNumber = Number(
            sPath.split("/").pop()
        ) + 1;

        var aRowErrors = [];

        // =============================================
        // MANDATORY FIELD VALIDATION
        // =============================================

        aMandatoryFields.forEach(function (oField) {

            if (this._isEmptyValue(oItem[oField.field])) {

                aRowErrors.push(
                    oField.label + " is mandatory."
                );

            }

        }.bind(this));

        // =============================================
        // UNIQUE ROW ID VALIDATION
        // =============================================

        if (
            !oItem.RowId ||
            oUsedRowIds.has(oItem.RowId)
        ) {

            aRowErrors.push(
                "Invalid or duplicate Line Item ID."
            );

        } else {

            oUsedRowIds.add(oItem.RowId);

        }

        // =============================================
        // PART NUMBER VALIDATION
        // =============================================

        if (oItem.PartNumberState === "Error") {

            aRowErrors.push(
                oItem.PartNumberStateText ||
                "Invalid Part Number."
            );

        }

        // Duplicate part validation among selected rows

        if (oItem.ModelCode) {

            if (oUsedParts.has(oItem.ModelCode)) {

                aRowErrors.push(
                    "Duplicate Part Number: " + oItem.ModelCode
                );

            } else {

                oUsedParts.add(oItem.ModelCode);

            }

        }

        // Validate selected part and case against master data

        var oMasterRecord = aHeaderRecords.find(
            function (oRecord) {

                return (
                    oRecord.ModelFamily === oItem.ModelFamily &&
                    oRecord.ModelCode === oItem.ModelCode &&
                    oRecord.CaseNumber === oItem.CaseNumber
                );

            }
        );

        if (!oMasterRecord) {

            aRowErrors.push(
                "Invalid Model Family, Part Number or Case Number."
            );

        } else {

            if (
                String(oMasterRecord.HuNumber) !==
                String(oItem.HuNumber)
            ) {

                aRowErrors.push("Invalid HU Number.");

            }

            if (
                Number(oMasterRecord.BilledQty) !==
                Number(oItem.BilledQty)
            ) {

                aRowErrors.push("Invalid Billed Quantity.");

            }

        }

        // =============================================
        // CLAIM QUANTITY VALIDATION
        // =============================================

        var nClaimQty = Number(oItem.ClaimQty);

        var nBilledQty = Number(oItem.BilledQty);
        var nAvailableQty = Number(oItem.AvailableQty);

        var sQtyError = "";

        if (
            !Number.isFinite(nBilledQty) ||
            nBilledQty <= 0
        ) {

            sQtyError = "Invalid Billed Quantity.";

        } else if (
            this._isEmptyValue(oItem.ClaimQty)
        ) {

            sQtyError = "Claim Quantity is mandatory.";

        } else if (
            !Number.isFinite(nClaimQty) ||
            nClaimQty <= 0
        ) {

            sQtyError =
                "Claim Quantity must be greater than zero.";

        } else if (nClaimQty > nBilledQty) {

            sQtyError =
                "Claim Quantity cannot exceed Billed Quantity.";

        } else if (
            oItem.Uom === "NOS" &&
            !Number.isInteger(nClaimQty)
        ) {

            sQtyError =
                "Claim Quantity must be a whole number.";

        }

        oModel.setProperty(
            sPath + "/ClaimQtyState",
            sQtyError ? "Error" : "None"
        );

        oModel.setProperty(
            sPath + "/ClaimQtyStateText",
            sQtyError
        );

        if (sQtyError) {

            aRowErrors.push(sQtyError);

        }

        // =============================================
        // IMAGE AND VIDEO VALIDATION
        // =============================================

        var aImages = Array.isArray(oItem.Images)
            ? oItem.Images
            : [];

        var bHasImage = aImages.some(function (oImage) {

            return !!(
                oImage &&
                oImage.AttachmentId &&
                oImage.src
            );

        });

        var bHasVideo = !!(
            oItem.Video &&
            oItem.Video.AttachmentId &&
            oItem.Video.src
        );

        // At least one image or video is mandatory

        if (!bHasImage && !bHasVideo) {

            aRowErrors.push(
                "Please attach at least one image or video."
            );

        }

        // =============================================
        // COLLECT ROW SPECIFIC ERRORS
        // =============================================

        if (aRowErrors.length) {

            aErrors.push(

                "Row " + iRowNumber +
                " (" + (oItem.RowId || "No ID") + "):\n" +

                Array.from(new Set(aRowErrors))
                    .map(function (sError) {

                        return "• " + sError;

                    }).join("\n")

            );

        }

    }.bind(this));

    return aErrors;

},

onSubmit: async function () {

    var oView = this.getView();

    var oModel = oView.getModel("ckdModel");

    var oTable = this.byId("itemTable");

    var oHeader = oModel.getProperty("/header");

    // =============================================
    // CHECK WHETHER HEADER DETAILS ARE LOADED
    // =============================================

    if (!oModel.getProperty("/ui/headerFieldsEnabled")) {

        MessageBox.warning(
            "Please select Invoice Number and Sales Order and click Go."
        );

        return;

    }

    // =============================================
    // GET ONLY SELECTED LINE ITEMS
    // =============================================

    var aSelectedItems = oTable.getSelectedItems();

    if (!aSelectedItems.length) {

        MessageBox.warning(
            "Please select at least one line item to submit."
        );

        return;

    }

    var aSelectedContexts = aSelectedItems.map(
        function (oItem) {

            return oItem.getBindingContext("ckdModel");

        }
    );

    if (aSelectedContexts.some(function (oContext) {

        return !oContext;

    })) {

        MessageBox.error(
            "Unable to identify the selected line items."
        );

        return;

    }

    // =============================================
    // VALIDATE HEADER AND SELECTED LINE ITEMS
    // =============================================

    var aHeaderErrors = this._validateHeaderFields();

    var aLineItemErrors = this._validateSelectedLineItems(
        aSelectedContexts
    );

    var aErrors = [];

    if (aHeaderErrors.length) {

        aErrors.push(
            "HEADER DETAILS:\n" +
            aHeaderErrors.join("\n")
        );

    }

    if (aLineItemErrors.length) {

        aErrors.push(
            "LINE ITEM DETAILS:\n\n" +
            aLineItemErrors.join("\n\n")
        );

    }

    // Stop submission if any validation fails

    if (aErrors.length) {

        MessageBox.error(

            "Please complete all mandatory fields.\n\n" +
            aErrors.join("\n\n"),

            {
                title: "Submission Validation"
            }

        );

        return;

    }

    // =============================================
    // PREPARE ONLY SELECTED LINE ITEMS
    // =============================================

    var aSubmitItems = aSelectedContexts.map(
        function (oContext) {

            var oItem = JSON.parse(
                JSON.stringify(oContext.getObject())
            );

            // Remove UI-specific properties

            [
                "ModelCodeList",
                "ModelDescList",
                "CaseNumberList",
                "HuNumberList",
                "PartEnabled",
                "PartSelected",
                "CaseEnabled",
                "HuEnabled",
                "PartNumberInput",
                "PartNumberState",
                "PartNumberStateText",
                "ClaimQtyState",
                "ClaimQtyStateText"

            ].forEach(function (sField) {

                delete oItem[sField];

            });

            return oItem;

        }
    );

    var oSubmitHeader = JSON.parse(
        JSON.stringify(oHeader)
    );

    // =============================================
    // PREPARE SUBMISSION PAYLOAD
    // =============================================

    var oPayload = {

        Mail: await this.getOwnerComponent()
            .getLoggedInEmail(),

        InvoiceNo: oHeader.InvoiceNo,

        SalesClaim: oHeader.SalesClaim,

        HeaderData: JSON.stringify(oSubmitHeader),

        ItemData: JSON.stringify(aSubmitItems)

    };

    // =============================================
    // CONFIRM SUBMISSION
    // =============================================

    MessageBox.confirm(

        "Are you sure you want to submit " +
        aSubmitItems.length +
        " selected line item(s)?",

        {

            title: "Confirm Submission",

            actions: [
                MessageBox.Action.OK,
                MessageBox.Action.CANCEL
            ],

            emphasizedAction: MessageBox.Action.OK,

            onClose: async function (sAction) {

    if (sAction !== MessageBox.Action.OK) {
        return;
    }

    oView.setBusy(true);

    try {

        var oResult = await this._executeAction(
            "submitQPR",
            oPayload
        );

        if (!oResult || !oResult.success) {

            throw new Error(
                oResult?.message ||
                "Unable to submit QPR request."
            );

        }

        MessageBox.success(

            "QPR submitted successfully.\n\n" +

            "QPR Number: " +
            oResult.QprNumber + "\n" +

            "Submitted Items: " +
            oResult.SubmittedItems,

            {
                title: "Submission Successful"
            }

        );

        await this._refreshRequestScreen();

    } catch (oError) {

        console.error(
            "QPR Submission Failed:",
            oError
        );

        MessageBox.error(
            oError.message ||
            "Unable to submit QPR request."
        );

    } finally {

        oView.setBusy(false);

    }

}.bind(this)

        }

    );

},

        // =============================================
        // CANCEL REQUEST AND DELETE EXISTING DRAFT
        // =============================================

        onCancel: async function () {

            var oView = this.getView();

            var oModel = oView.getModel("ckdModel");

            var oHeader = oModel.getProperty("/header");

            var sInvoiceNo = oHeader.InvoiceNo;

            var sSalesOrder = oHeader.SalesClaim;

            oView.setBusy(true);

            try {

                // =============================================
                // DELETE EXISTING DRAFT FROM DATABASE
                // =============================================

                if (sInvoiceNo && sSalesOrder) {

                    var sEmail = await this.getOwnerComponent()
                        .getLoggedInEmail();

                    var oResult = await this._executeAction(

                        "deleteQPRDraft",

                        {

                            Mail: sEmail,

                            InvoiceNo: sInvoiceNo,

                            SalesClaim: sSalesOrder

                        }

                    );

                    if (!oResult || oResult.value !== true) {

                        throw new Error(
                            "Unable to cancel the request."
                        );

                    }

                }

                // =============================================
                // RESET ENTIRE REQUEST SCREEN
                // =============================================

                await this._refreshRequestScreen();

                MessageToast.show(
                    "Request cancelled successfully.",
                    {
                        duration: 3000
                    }
                );

            } catch (oError) {

                console.error(
                    "Request cancellation failed:",
                    oError
                );

                MessageBox.error(
                    oError.message ||
                    "Unable to cancel the request."
                );

            } finally {

                oView.setBusy(false);

            }

        },

        _syncNumberRanges: function (aItems) {

    var that = this;

    function updateCounter(sId) {

        var aMatch = /^(ITM|IMG|VID)(\d+)$/.exec(
            sId || ""
        );

        if (!aMatch) {
            return;
        }

        var sPrefix = aMatch[1];

        var iNumber = Number(aMatch[2]);

        that._numberRanges[sPrefix] = Math.max(

            that._numberRanges[sPrefix] || 0,

            iNumber

        );

    }

    (aItems || []).forEach(function (oItem) {

        updateCounter(oItem.RowId);

        (oItem.Images || []).forEach(function (oImage) {

            updateCounter(oImage.AttachmentId);

        });

        if (oItem.Video) {

            updateCounter(oItem.Video.AttachmentId);

        }

    });

},
        _readMediaFile: function (oFile) {

    var sPrefix = oFile.type.startsWith("image/")
        ? "IMG"
        : "VID";

    var sAttachmentId = this._generateUniqueId(sPrefix);

    return new Promise(function (resolve, reject) {

        var oReader = new FileReader();

        oReader.onload = function () {

            resolve({
                AttachmentId: sAttachmentId,
                fileName: oFile.name,
                mimeType: oFile.type,
                fileSize: oFile.size,
                src: oReader.result,
                uploadedAt: new Date().toISOString()
            });

        };

        oReader.onerror = function () {

            reject(new Error(
                "Unable to read file: " + oFile.name
            ));

        };

        oReader.readAsDataURL(oFile);

    });

},
    });
});