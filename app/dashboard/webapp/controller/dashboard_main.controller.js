sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageToast",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/ui/export/Spreadsheet",
    "sap/m/BusyDialog"
], function (Controller, JSONModel, MessageToast, Filter, FilterOperator, Spreadsheet, BusyDialog) {
    "use strict";

    return Controller.extend("ns.dashboard.controller.dashboard_main", {

        _readOData: function (oModel, sPath, mOptions) {
            mOptions = mOptions || {};
            var mPage = mOptions.urlParameters || {};
            var iStart = Number(mPage.$skip || 0);
            var iLimit = mPage.$top == null ? Infinity : Number(mPage.$top);
            var bMedia = sPath === "/QPRDocumentSet";
            var mParameters = { $$groupId: "$direct" };
            if (bMedia) {
                mParameters.$select = "InvoiceNo,SalesClaim,QprNumber,ItemNum,DocumentId,Filename,FileType,Mimetype,Comments";
            }
            var oBinding;
            return Promise.resolve().then(async function () {
                oBinding = oModel.bindList(sPath, undefined, undefined, mOptions.filters || [], mParameters);
                var aRows = [];
                while (aRows.length < iLimit) {
                    var iSize = Math.min(200, iLimit - aRows.length);
                    var aContexts = await oBinding.requestContexts(iStart + aRows.length, iSize);
                    if (!aContexts.length) { break; }
                    for (var oContext of aContexts) {
                        var oRow = Object.assign({}, oContext.getObject());
                        if (bMedia) {
                            var sCanonical = await oModel.requestCanonicalPath(oContext);
                            oRow.MediaUrl = oModel.getServiceUrl().replace(/\/$/, "") + sCanonical + "/Value";
                        }
                        aRows.push(oRow);
                    }
                    if (oBinding.isLengthFinal() && iStart + aRows.length >= oBinding.getLength()) { break; }
                }
                return aRows;
            }).then(function (aRows) {
                if (mOptions.success) { mOptions.success({ results: aRows }); }
            }).catch(function (oError) {
                if (mOptions.error) { mOptions.error(oError); } else { console.error(oError); }
            }).finally(function () { if (oBinding) { oBinding.destroy(); } });
        },


        onAdditionalFilterChange: function () {
            this._applyDashboardFilters();
        },

        // _applyDashboardFilters: function () {
        //     var oVM = this.getView().getModel("viewModel");

        //     var aStages = this.byId("approvalStageFilter")
        //         .getSelectedKeys();

        //     var aCountries = this.byId("countryFilter")
        //         .getSelectedKeys();

        //     var sTab = this.byId("tabBar").getSelectedKey();

        //     var sOriginalPath = sTab === "Pending"
        //         ? "/allPendingList"
        //         : "/allCompletedList";

        //     var sTargetPath = sTab === "Pending"
        //         ? "/pendingList"
        //         : "/completedList";

        //     var aOriginal = oVM.getProperty(sOriginalPath) || [];

        //     var aFiltered = aOriginal.filter(function (oItem) {
        //         var sStage = String(
        //             oItem._RawCurrentStep || ""
        //         );

        //         var sCountry = String(
        //             oItem.Country || ""
        //         );

        //         // Match ANY selected approval stage
        //         var bStageMatch = aStages.length === 0 ||
        //             aStages.indexOf(sStage) !== -1;

        //         // Match ANY selected country
        //         var bCountryMatch = aCountries.length === 0 ||
        //             aCountries.some(function (sSelectedCountry) {
        //                 return sSelectedCountry.toUpperCase() ===
        //                     sCountry.toUpperCase();
        //             });

        //         // Both filter categories must match
        //         return bStageMatch && bCountryMatch;
        //     });

        //     oVM.setProperty(sTargetPath, aFiltered);

        //     if (sTab === "Pending") {
        //         oVM.setProperty("/pendingCount", aFiltered.length);
        //     } else {
        //         oVM.setProperty("/completedCount", aFiltered.length);
        //     }
        // },
        _applyDashboardFilters: function () {

            var oVM = this.getView().getModel("viewModel");

            var aStages = this.byId("approvalStageFilter").getSelectedKeys();
            var aCountries = this.byId("countryFilter").getSelectedKeys();

            var oQprRange = this._oAppliedQprRange || null;

            // Apply filters to ALL THREE tables
            var aLists = [
                {
                    original: "/allPendingList",
                    target: "/pendingList",
                    count: "/pendingCount"
                },
                {
                    original: "/allCompletedList",
                    target: "/completedList",
                    count: "/completedCount"
                },
                {
                    original: "/allRejectedList",
                    target: "/rejectedList",
                    count: "/rejectedCount"
                }
            ];

            aLists.forEach(function (oList) {

                var aOriginal = oVM.getProperty(oList.original) || [];

                var aFiltered = aOriginal.filter(function (oItem) {

                    var sStage = String(oItem._RawCurrentStep || "");
                    var sCountry = String(oItem.Country || "");

                    var bStageMatch = aStages.length === 0 ||
                        aStages.indexOf(sStage) !== -1;

                    var bCountryMatch = aCountries.length === 0 ||
                        aCountries.some(function (sSelectedCountry) {
                            return sSelectedCountry.toUpperCase() ===
                                sCountry.toUpperCase();
                        });

                    var bQprMatch = true;

                    if (oQprRange) {

                        var oCurrent = this._parseQprNumber(oItem.QprNumber);

                        if (!oCurrent) {
                            bQprMatch = false;
                        } else {

                            var oFrom = oQprRange.from;
                            var oTo = oQprRange.to;

                            if (oFrom && oFrom.type &&
                                oCurrent.type !== oFrom.type) {
                                bQprMatch = false;
                            }

                            if (bQprMatch && oTo && oTo.type &&
                                oCurrent.type !== oTo.type) {
                                bQprMatch = false;
                            }

                            if (bQprMatch && oFrom && oFrom.suffix) {
                                if (!oCurrent.suffix ||
                                    oCurrent.suffix.indexOf(oFrom.suffix) !== 0) {
                                    bQprMatch = false;
                                }
                            }

                            if (bQprMatch && oTo && oTo.suffix) {
                                if (!oCurrent.suffix ||
                                    oCurrent.suffix.indexOf(oTo.suffix) !== 0) {
                                    bQprMatch = false;
                                }
                            }

                            if (bQprMatch) {

                                if (oFrom && !oTo) {

                                    if (oFrom.number !== null &&
                                        oCurrent.number !== null) {

                                        bQprMatch =
                                            oCurrent.prefix === oFrom.prefix &&
                                            oCurrent.number >= oFrom.number;

                                    } else {
                                        bQprMatch =
                                            oCurrent.raw.indexOf(oFrom.raw) === 0;
                                    }

                                } else if (!oFrom && oTo) {

                                    if (oTo.number !== null &&
                                        oCurrent.number !== null) {

                                        bQprMatch =
                                            oCurrent.prefix === oTo.prefix &&
                                            oCurrent.number <= oTo.number;

                                    } else {
                                        bQprMatch =
                                            oCurrent.raw.indexOf(oTo.raw) === 0;
                                    }

                                } else if (oFrom && oTo) {

                                    if (oFrom.number !== null &&
                                        oTo.number !== null &&
                                        oCurrent.number !== null) {

                                        bQprMatch =
                                            oCurrent.prefix === oFrom.prefix &&
                                            oCurrent.number >= oFrom.number &&
                                            oCurrent.number <= oTo.number;

                                    } else {
                                        bQprMatch =
                                            oCurrent.raw.indexOf(oFrom.raw) === 0;
                                    }
                                }
                            }
                        }
                    }

                    return bStageMatch && bCountryMatch && bQprMatch;

                }.bind(this));

                oVM.setProperty(oList.target, aFiltered);
                oVM.setProperty(oList.count, aFiltered.length);

            }.bind(this));

        },

        onDashboardTabSelect: function () {

            this._applyDashboardFilters();

        },

        onPendingPress: function () {

            this.byId("tabBar").setSelectedKey("Pending");

            this._applyDashboardFilters();
        },

        onCompletedPress: function () {

            this.byId("tabBar").setSelectedKey("Completed");

            this._applyDashboardFilters();
        },

        onClearAdditionalFilters: function () {
            this.byId("approvalStageFilter").setSelectedKeys([]);
            this.byId("countryFilter").setSelectedKeys([]);

            this._applyDashboardFilters();
        },


        onInit: function () {
            var oVM = new JSONModel({
                pendingList: [],
                completedList: [],
                rejectedList: [],

                allPendingList: [],
                allCompletedList: [],
                allRejectedList: [],

                pendingCount: 0,
                completedCount: 0,
                rejectedCount: 0
            });

            this.getView().setModel(oVM, "viewModel");
            this.getView().setModel(
                new JSONModel({ countries: [] }),
                "countryModel"
            );

            this._oBusyDialog = new BusyDialog({
                title: "Downloading Excel",
                text: "Please wait while the Excel file is being prepared..."
            });

            this._oAppliedQprRange = null;
        },

        onAfterRendering: function () {

            if (this._bDataLoaded)
                return;

            this._bDataLoaded = true;
            this._loadDashboardData();
        },

        _parseQprNumber: function (sQpr) {
            if (!sQpr) {
                return null;
            }

            sQpr = String(sQpr).trim().toUpperCase();

            var aMatch = sQpr.match(/^(QPR_[^_]+)_(\d+)(?:_([^_]+))?(?:_(.*))?$/);

            if (aMatch) {
                return {
                    raw: sQpr,
                    prefix: aMatch[1],
                    number: parseInt(aMatch[2], 10),
                    type: aMatch[3] || null,
                    suffix: aMatch[4] || null
                };
            }

            return {
                raw: sQpr,
                prefix: sQpr,
                number: null,
                type: null,
                suffix: null
            };
        },

        _loadDashboardData: function () {

            var oVM = this.getView().getModel("viewModel");
            var oModel = null;

            if (this.getOwnerComponent())
                oModel = this.getOwnerComponent().getModel();


            if (!oModel)
                oModel = this.getView().getModel();


            if (!oModel)
                oModel = sap.ui.getCore().getModel();


            console.log("Dashboard OData Model:", oModel);

            if (!oModel) {
                MessageToast.show("OData model not found");
                return;
            }

            var sEmail = "";

var bLocal = 
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1";

if (sap.ushell && sap.ushell.Container) {
    try {
        sEmail = sap.ushell.Container
            .getService("UserInfo")
            .getUser()
            .getEmail();
    } catch (oError) {
        console.log("Unable to get user email:", oError);
    }
}

var aFilters = [];

if (bLocal) {

    // Local development: fetch all QPR records
    console.log("Local Mode: Fetching all QPR records");

} else if (sEmail) {

    // Work Zone: fetch respective user records
    aFilters.push(
        new Filter("Mail", FilterOperator.EQ, sEmail)
    );

} else {

    MessageToast.show("Unable to identify logged-in user");
    return;

}

console.log("Logged-in Email:", sEmail);
console.log("Dashboard Filters:", aFilters);

this._readOData(oModel, "/QPRHeaderSet", {

    filters: aFilters,

    success: function (oData) {

        console.log("QPR Header Data:", oData.results);
        console.log("Total QPR Records:", oData.results.length);
        console.table(oData.results);

                    var aPending = [];
                    var aCompleted = [];
                    var aRejected = [];

                    var mStepMap = {
                        "01": "1 - Assembler QPR Raise",
                        "02": "2 - QPR Acceptance CKD Assembler Quality",
                        "03": "3 - Manufacturing Quality",
                        "04": "4 - CKD Quality",
                        "05": "5 - Project Team - Parts Details",
                        "06": "6 - Finance INR Pricing",
                        "07": "7 - Spares Country Pricing",
                        "08": "8 - Project Team - Shipment Packing",
                        "09": "9 - DCD Transport Cost",
                        "10": "10 - QPR Approval manufacturing Quality Head",
                        "11": "11 - DCD Shipment Invoicing",
                        "12": "12 - Assembler Receipt Acknowledgetment"
                    };

                    var aCountries = [];
                    var mCountryMap = {};

                    (oData.results || []).forEach(function (oItem) {
                        var sCountry = String(oItem.Country || "").trim();

                        if (!sCountry) {
                            return;
                        }

                        var sKey = sCountry.toUpperCase();

                        if (!mCountryMap[sKey]) {
                            mCountryMap[sKey] = true;

                            aCountries.push({
                                key: sCountry,
                                text: sCountry
                            });
                        }
                    });

                    aCountries.sort(function (a, b) {
                        return a.text.localeCompare(b.text);
                    });

                    this.getView()
                        .getModel("countryModel")
                        .setProperty("/countries", aCountries);

                    console.log("Countries loaded:", aCountries);

                    (oData.results || []).forEach(function (oItem) {

                        oItem._RawCurrentStep = String(oItem.CurrentStep || "");

                        oItem.CurrentStep =
                            mStepMap[oItem._RawCurrentStep] ||
                            oItem._RawCurrentStep;

                        // Calculate Total Cost - RE
                        var fMaterialCostRe = parseFloat(oItem.TotalMatCostRe) || 0;
                        var fFreightCostRe = parseFloat(oItem.TotalFrtCostRe) || 0;

                        oItem.TotalCostRe = parseFloat(
                            (fMaterialCostRe + fFreightCostRe).toFixed(3)
                        );

                        // Calculate Total Cost - Assembler
                        var fMaterialCostAs = parseFloat(oItem.TotalMatCostAs) || 0;
                        var fFreightCostAs = parseFloat(oItem.TotalFrtCostAs) || 0;

                        oItem.TotalCostAs = parseFloat(
                            (fMaterialCostAs + fFreightCostAs).toFixed(3)
                        );

                        var sOverallStat = String(oItem.OverallStat || "")
                            .trim()
                            .toUpperCase();

                        if (sOverallStat === "REJECTED") {

                            aRejected.push(oItem);

                        } else if (
                            oItem._RawCurrentStep === "00" ||
                            sOverallStat === "COMPLETED"
                        ) {

                            aCompleted.push(oItem);

                        } else {

                            aPending.push(oItem);

                        }
                    });

                    // ======================================================
// LOAD REJECTED LINE ITEMS
// ======================================================

var aHeaderRows = oData.results || [];

var fnGetQPRKey = function (oItem) {
    return JSON.stringify([
        oItem.QprNumber,
        oItem.InvoiceNo,
        oItem.SalesClaim
    ]);
};

// Publish dashboard data
var fnUpdateDashboard = function () {

    oVM.setProperty("/allPendingList", aPending.slice());
    oVM.setProperty("/allCompletedList", aCompleted.slice());
    oVM.setProperty("/allRejectedList", aRejected.slice());

    oVM.setProperty("/pendingList", aPending.slice());
    oVM.setProperty("/completedList", aCompleted.slice());
    oVM.setProperty("/rejectedList", aRejected.slice());

    oVM.setProperty("/pendingCount", aPending.length);
    oVM.setProperty("/completedCount", aCompleted.length);
    oVM.setProperty("/rejectedCount", aRejected.length);

    console.log("Pending Requests:", aPending);
    console.log("Completed Requests:", aCompleted);
    console.log("Rejected Requests:", aRejected);

};

// Initially load header-level dashboard data
fnUpdateDashboard();

if (!aHeaderRows.length) {
    return;
}

// Restrict line items to the QPR headers already loaded
var aQPRFilters = aHeaderRows.map(function (oHeader) {

    return new Filter({
        filters: [
            new Filter(
                "QprNumber",
                FilterOperator.EQ,
                oHeader.QprNumber
            ),
            new Filter(
                "InvoiceNo",
                FilterOperator.EQ,
                oHeader.InvoiceNo
            ),
            new Filter(
                "SalesClaim",
                FilterOperator.EQ,
                oHeader.SalesClaim
            )
        ],
        and: true
    });

});

this._readOData(oModel, "/QPRApprvHeaderItemSet", {

    filters: [
        new Filter({
            filters: aQPRFilters,
            and: false
        }),
        new Filter(
            "ApprovalFlag",
            FilterOperator.EQ,
            false
        )
    ],

    success: function (oItemData) {

        var aRejectedItems = oItemData.results || [];

        console.log("Rejected Line Items:", aRejectedItems);

        var mRejectedQPRs = new Set();

        aRejectedItems.forEach(function (oItem) {

            if (oItem.ApprovalFlag === false) {
                mRejectedQPRs.add(fnGetQPRKey(oItem));
            }

        });

        // Prevent duplicate rejected QPR records
        var mExistingRejected = new Set(
            aRejected.map(fnGetQPRKey)
        );

        aHeaderRows.forEach(function (oHeader) {

            var sKey = fnGetQPRKey(oHeader);

            if (
                mRejectedQPRs.has(sKey) &&
                !mExistingRejected.has(sKey)
            ) {

                aRejected.push(
                    Object.assign({}, oHeader)
                );

                mExistingRejected.add(sKey);

            }

        });

        fnUpdateDashboard();

        this._applyDashboardFilters();

    }.bind(this),

    error: function (oError) {

        console.error(
            "Rejected line items fetch failed:",
            oError
        );

        MessageToast.show(
            "Unable to load rejected line items"
        );

    }

});

                }.bind(this),


                error: function (oError) {
                    console.error("Dashboard Read Error:", oError);
                    MessageToast.show("Failed to load dashboard data");
                }
            });
        },

        onAssemblerSearch: function (oEvent) {

            var sValue = oEvent.getParameter("newValue") ||
                oEvent.getParameter("query");

            var oPendingBinding = this.byId("pendingTable").getBinding("items");
            var oCompletedBinding = this.byId("completedTable").getBinding("items");
            var oRejectedBinding = this.byId("rejectedTable").getBinding("items");

            if (!sValue) {

                if (oPendingBinding) {
                    oPendingBinding.filter([]);
                }

                if (oCompletedBinding) {
                    oCompletedBinding.filter([]);
                }
                if (oRejectedBinding) {
                    oRejectedBinding.filter([]);
                }

                return;
            }

            var oFilter = new Filter(
                "AssemblerId",
                FilterOperator.Contains,
                sValue
            );

            // Apply to BOTH tables
            if (oPendingBinding) {
                oPendingBinding.filter([oFilter]);
            }

            if (oCompletedBinding) {
                oCompletedBinding.filter([oFilter]);
            }
            if (oRejectedBinding) {
                oRejectedBinding.filter([oFilter]);
            }
        },

        onQPRPress: function (oEvent) {

            var oContext = oEvent.getSource().getBindingContext("viewModel");

            if (!oContext)
                oContext = oEvent.getSource().getParent().getBindingContext("viewModel");

            if (!oContext) { return; }
            var oData = oContext.getObject();
            this.getOwnerComponent().getRouter().navTo("RouteDashboardObject", { qpr: encodeURIComponent(oData.QprNumber), invoice: encodeURIComponent(oData.InvoiceNo), claim: encodeURIComponent(oData.SalesClaim) });
        },

        formatDate: function (vDate) {

            if (!vDate)
                return "";

            var oDate = vDate instanceof Date ? vDate : new Date(vDate);

            var dd = String(oDate.getDate()).padStart(2, "0");
            var mm = String(oDate.getMonth() + 1).padStart(2, "0");
            var yyyy = oDate.getFullYear();

            return dd + "/" + mm + "/" + yyyy;
        },


        onDateFilter: function () {

            var oFromDate = this.byId("fromDate").getDateValue();
            var oToDate = this.byId("toDate").getDateValue();

            var oPendingBinding = this.byId("pendingTable").getBinding("items");
            var oCompletedBinding = this.byId("completedTable").getBinding("items");
            var oRejectedBinding = this.byId("rejectedTable").getBinding("items");

            if (!oFromDate && !oToDate) {
                if (oPendingBinding) oPendingBinding.filter([]);
                if (oCompletedBinding) oCompletedBinding.filter([]);
                if (oRejectedBinding) oRejectedBinding.filter([]);
                return;
            }

            var aFilters = [];

            if (oFromDate) {
                oFromDate.setHours(0, 0, 0, 0);
            }

            if (oToDate) {
                oToDate.setHours(23, 59, 59, 999);
            }

            if (oFromDate && oToDate) {
                aFilters.push(
                    new Filter("ReqRaiseDate", FilterOperator.BT, oFromDate, oToDate)
                );
            } else if (oFromDate) {
                aFilters.push(
                    new Filter("ReqRaiseDate", FilterOperator.GE, oFromDate)
                );
            } else if (oToDate) {
                aFilters.push(
                    new Filter("ReqRaiseDate", FilterOperator.LE, oToDate)
                );
            }

            // Apply date filter to all three tables
            if (oPendingBinding) oPendingBinding.filter(aFilters);
            if (oCompletedBinding) oCompletedBinding.filter(aFilters);
            if (oRejectedBinding) oRejectedBinding.filter(aFilters);
        },



        onClearDateFilter: function () {

            this.byId("fromDate").setDateValue(null);
            this.byId("toDate").setDateValue(null);

            var oPendingBinding = this.byId("pendingTable").getBinding("items");
            var oCompletedBinding = this.byId("completedTable").getBinding("items");
            var oRejectedBinding = this.byId("rejectedTable").getBinding("items");

            // Clear date filters from all three tables
            if (oPendingBinding) oPendingBinding.filter([]);
            if (oCompletedBinding) oCompletedBinding.filter([]);
            if (oRejectedBinding) oRejectedBinding.filter([]);
        },


        // onQprRangeFilter: function () {

        //     var sFrom = this.byId("fromQpr").getValue().trim();
        //     var sTo = this.byId("toQpr").getValue().trim();

        //     var oVM = this.getView().getModel("viewModel");

        //     var sKey = this.byId("tabBar").getSelectedKey();

        //     var sListPath = sKey === "Pending"
        //         ? "/pendingList"
        //         : "/completedList";

        //     var sOriginalPath = sKey === "Pending"
        //         ? "/allPendingList"
        //         : "/allCompletedList";

        //     var aOriginal = oVM.getProperty(sOriginalPath) || [];

        //     if (sFrom && !sTo) {

        //         var sSearch = sFrom.toUpperCase();

        //         var aMatched = aOriginal.filter(function (oItem) {
        //             return String(oItem.QprNumber || "")
        //                 .toUpperCase()
        //                 .includes(sSearch);
        //         });

        //         oVM.setProperty(sListPath, aMatched);

        //         MessageToast.show(aMatched.length + " record(s) found");
        //         return;
        //     }


        //     // Parse the complete QPR number
        //     var parseQPR = function (sQpr) {
        //         if (!sQpr) {
        //             return null;
        //         }

        //         var aParts = sQpr.trim().split("_");

        //         if (aParts.length !== 6 || aParts[0].toUpperCase() !== "QPR") {
        //             return null;
        //         }

        //         if (!/^\d+$/.test(aParts[2])) {
        //             return null;
        //         }

        //         return {
        //             prefix: aParts[1].toUpperCase(),
        //             number: parseInt(aParts[2], 10),
        //             type: aParts[3].toUpperCase(),
        //             suffix: aParts[4].toUpperCase(),
        //             date: aParts[5]
        //         };
        //     };

        //     var oFrom = parseQPR(sFrom);
        //     var oTo = parseQPR(sTo);

        //     // Validate inputs
        //     if (sFrom && !oFrom) {
        //         MessageToast.show("Invalid From QPR");
        //         return;
        //     }

        //     if (sTo && !oTo) {
        //         MessageToast.show("Invalid To QPR");
        //         return;
        //     }

        //     // From and To must belong to the same QPR group
        //     if (oFrom && oTo) {

        //         if (
        //             oFrom.prefix !== oTo.prefix ||
        //             oFrom.type !== oTo.type ||
        //             oFrom.suffix !== oTo.suffix ||
        //             oFrom.date !== oTo.date
        //         ) {
        //             MessageToast.show(
        //                 "From and To QPR must have the same prefix, type, suffix and date"
        //             );
        //             return;
        //         }

        //         if (oFrom.number > oTo.number) {
        //             MessageToast.show(
        //                 "From QPR number cannot be greater than To QPR number"
        //             );
        //             return;
        //         }
        //     }

        //     // Apply complete QPR range filtering
        //     var aFiltered = aOriginal.filter(function (oItem) {

        //         var oCurrent = parseQPR(oItem.QprNumber);

        //         if (!oCurrent) {
        //             return false;
        //         }

        //         if (oFrom && oTo) {

        //             return (
        //                 oCurrent.prefix === oFrom.prefix &&
        //                 oCurrent.type === oFrom.type &&
        //                 oCurrent.suffix === oFrom.suffix &&
        //                 oCurrent.date === oFrom.date &&
        //                 oCurrent.number !== null &&
        //                 oCurrent.number >= oFrom.number &&
        //                 oCurrent.number <= oTo.number
        //             );
        //         }

        //         if (oFrom) {
        //             return (
        //                 oCurrent.prefix === oFrom.prefix &&
        //                 oCurrent.type === oFrom.type &&
        //                 oCurrent.suffix === oFrom.suffix &&
        //                 oCurrent.date === oFrom.date &&
        //                 oCurrent.number === oFrom.number
        //             );
        //         }

        //         if (oTo) {
        //             return (
        //                 oCurrent.prefix === oTo.prefix &&
        //                 oCurrent.type === oTo.type &&
        //                 oCurrent.suffix === oTo.suffix &&
        //                 oCurrent.date === oTo.date &&
        //                 oCurrent.number === oTo.number
        //             );
        //         }

        //         return true;
        //     });

        //     oVM.setProperty(sListPath, aFiltered);

        //     MessageToast.show(
        //         aFiltered.length + " record(s) found"
        //     );


        //     var oFrom = parseQPR(sFrom);
        //     var oTo = parseQPR(sTo);


        //     // =========================================================
        //     // Validation
        //     // =========================================================

        //     if (sFrom && !oFrom) {

        //         MessageToast.show("Invalid From QPR");
        //         return;
        //     }

        //     if (sTo && !oTo) {

        //         MessageToast.show("Invalid To QPR");
        //         return;
        //     }


        //     // =========================================================
        //     // PREFIX
        //     // =========================================================

        //     if (
        //         oFrom &&
        //         oTo &&
        //         oFrom.prefix !== oTo.prefix
        //     ) {

        //         MessageToast.show(
        //             "From and To QPR must have the same prefix"
        //         );

        //         return;
        //     }


        //     // =========================================================
        //     // TYPE
        //     // Only compare if both are provided
        //     // =========================================================

        //     if (
        //         oFrom &&
        //         oTo &&
        //         oFrom.type &&
        //         oTo.type &&
        //         oFrom.type !== oTo.type
        //     ) {

        //         MessageToast.show(
        //             "From and To QPR must have the same type"
        //         );

        //         return;
        //     }


        //     // =========================================================
        //     // SUFFIX
        //     // Only compare if both are provided
        //     // =========================================================

        //     if (
        //         oFrom &&
        //         oTo &&
        //         oFrom.suffix &&
        //         oTo.suffix &&
        //         oFrom.suffix !== oTo.suffix
        //     ) {

        //         MessageToast.show(
        //             "From and To QPR must have the same suffix"
        //         );

        //         return;
        //     }


        //     // =========================================================
        //     // FILTER
        //     // =========================================================

        //     var aFiltered = aOriginal.filter(function (oItem) {

        //         var oCurrent = parseQPR(oItem.QprNumber);

        //         if (!oCurrent) {
        //             return false;
        //         }

        //         if (oFrom && oTo) {

        //             // Prefix must match
        //             if (oCurrent.prefix !== oFrom.prefix ||
        //                 oCurrent.prefix !== oTo.prefix) {
        //                 return false;
        //             }

        //             // Type must match
        //             if (oCurrent.type !== oFrom.type ||
        //                 oCurrent.type !== oTo.type) {
        //                 return false;
        //             }

        //             // Suffix must match
        //             if (oCurrent.suffix !== oFrom.suffix ||
        //                 oCurrent.suffix !== oTo.suffix) {
        //                 return false;
        //             }

        //             // Date must match exactly
        //             if (oCurrent.date !== oFrom.date ||
        //                 oCurrent.date !== oTo.date) {
        //                 return false;
        //             }

        //             // Sequence number must be within the range
        //             return oCurrent.number >= oFrom.number &&
        //                 oCurrent.number <= oTo.number;
        //         }

        //         if (oFrom && !oTo) {

        //             // Prefix
        //             if (oCurrent.prefix !== oFrom.prefix) {
        //                 return false;
        //             }

        //             // If number exists, it MUST be exactly equal
        //             if (
        //                 oFrom.number !== null &&
        //                 oCurrent.number !== oFrom.number
        //             ) {
        //                 return false;
        //             }

        //             // Type
        //             if (
        //                 oFrom.type &&
        //                 oCurrent.type !== oFrom.type
        //             ) {
        //                 return false;
        //             }

        //             // Suffix
        //             if (
        //                 oFrom.suffix &&
        //                 oCurrent.suffix !== oFrom.suffix
        //             ) {
        //                 return false;
        //             }

        //             return true;
        //         }

        //         if (!oFrom && oTo) {

        //             // Prefix
        //             if (oCurrent.prefix !== oTo.prefix) {
        //                 return false;
        //             }

        //             // Number
        //             if (
        //                 oTo.number !== null &&
        //                 oCurrent.number !== oTo.number
        //             ) {
        //                 return false;
        //             }

        //             // Type
        //             if (
        //                 oTo.type &&
        //                 oCurrent.type !== oTo.type
        //             ) {
        //                 return false;
        //             }

        //             // Suffix
        //             if (
        //                 oTo.suffix &&
        //                 oCurrent.suffix !== oTo.suffix
        //             ) {
        //                 return false;
        //             }

        //             return true;
        //         }


        //         return true;
        //     });


        //     // =========================================================
        //     // Update list
        //     // =========================================================

        //     oVM.setProperty(
        //         sListPath,
        //         aFiltered
        //     );


        //     MessageToast.show(
        //         aFiltered.length +
        //         " record(s) found"
        //     );
        // },
        onQprRangeFilter: function () {
            var sFrom = this.byId("fromQpr").getValue().trim();
            var sTo = this.byId("toQpr").getValue().trim();

            if (!sFrom && !sTo) {
                MessageToast.show("Please enter From QPR or To QPR");
                return;
            }

            var oFrom = sFrom ? this._parseQprNumber(sFrom) : null;
            var oTo = sTo ? this._parseQprNumber(sTo) : null;

            if (oFrom && oTo) {
                if (oFrom.prefix !== oTo.prefix) {
                    MessageToast.show("From and To QPR must have the same prefix");
                    return;
                }

                if (oFrom.type && oTo.type && oFrom.type !== oTo.type) {
                    MessageToast.show("From and To QPR must have the same type (e.g., both VLM)");
                    return;
                }

                // NEW: Ensure suffixes (like date) match if both are provided
                if (oFrom.suffix && oTo.suffix && oFrom.suffix !== oTo.suffix) {
                    MessageToast.show("From and To QPR must have the same date/suffix (e.g., B_121026)");
                    return;
                }

                if (oFrom.number !== null && oTo.number !== null && oFrom.number > oTo.number) {
                    MessageToast.show("From QPR number cannot be greater than To QPR number");
                    return;
                }
            }

            this._oAppliedQprRange = {
                from: oFrom,
                to: oTo
            };

            this._applyDashboardFilters();

            var sKey = this.byId("tabBar").getSelectedKey();
            var oVM = this.getView().getModel("viewModel");
            var sPath = sKey === "Pending" ? "/pendingList" : "/completedList";
            var aFiltered = oVM.getProperty(sPath) || [];

            MessageToast.show(aFiltered.length + " record(s) found");
        },

        // onClearQprFilter: function () {

        //     this.byId("fromQpr").setValue("");
        //     this.byId("toQpr").setValue("");

        //     var oVM = this.getView().getModel("viewModel");

        //     var sKey = this.byId("tabBar").getSelectedKey();

        //     var sListPath = sKey === "Pending"
        //         ? "/pendingList"
        //         : "/completedList";

        //     var sOriginalPath = sKey === "Pending"
        //         ? "/allPendingList"
        //         : "/allCompletedList";

        //     var aOriginal = oVM.getProperty(sOriginalPath) || [];

        //     oVM.setProperty(sListPath, aOriginal.slice());
        // },


        onClearQprFilter: function () {

            this.byId("fromQpr").setValue("");
            this.byId("toQpr").setValue("");

            this._oAppliedQprRange = null;

            // Preserve approval stage and country filters
            this._applyDashboardFilters();

            MessageToast.show("QPR filter cleared");
        },

        onPendingPress: function () {
            this.byId("tabBar").setSelectedKey("Pending");
        },

        onCompletedPress: function () {
            this.byId("tabBar").setSelectedKey("Completed");
        },
        onRejectedPress: function () {
            this.byId("tabBar").setSelectedKey("Rejected");
        },

        onExcelDownload: function () {

            // =========================================================
            // OPEN BUSY DIALOG
            // =========================================================

            this._oBusyDialog.open();

            var oModel = this.getView().getModel();

            if (!oModel) {

                this._oBusyDialog.close();

                MessageToast.show(
                    "OData model not available"
                );

                return;
            }

            // =========================================================
            // GET SELECTED DASHBOARD TAB
            // =========================================================

            var sSelectedKey =
                this.byId("tabBar").getSelectedKey();

            var oTable;

            if (sSelectedKey === "Pending") {
                oTable = this.byId("pendingTable");
            } else if (sSelectedKey === "Completed") {
                oTable = this.byId("completedTable");
            } else {
                oTable = this.byId("rejectedTable");
            }

            var oBinding =
                oTable.getBinding("items");

            if (!oBinding) {

                this._oBusyDialog.close();

                MessageToast.show(
                    "Dashboard data not available"
                );

                return;
            }

            // =========================================================
            // GET CURRENTLY FILTERED DASHBOARD RECORDS
            // =========================================================

            var aContexts = oBinding.getContexts(
                0,
                oBinding.getLength()
            );

            if (!aContexts || !aContexts.length) {

                this._oBusyDialog.close();

                MessageToast.show(
                    "No data available for download"
                );

                return;
            }

            // =========================================================
            // STORE DASHBOARD HEADER DATA BY QPR
            // =========================================================

            var mDashboardData = {};
            var aQprNumbers = [];
            var aDashboardRows = [];

            aContexts.forEach(function (oContext) {

                var oDashboardData =
                    oContext.getObject();
                aDashboardRows.push(
                    Object.assign({}, oDashboardData)
                );

                var sQprNumber =
                    oDashboardData.QprNumber;

                if (!sQprNumber) {
                    return;
                }

                if (
                    aQprNumbers.indexOf(sQprNumber) === -1
                ) {
                    aQprNumbers.push(sQprNumber);
                }

                if (!mDashboardData[sQprNumber]) {

                    mDashboardData[sQprNumber] = {

                        QprNumber:
                            sQprNumber,

                        InvoiceNo:
                            oDashboardData.InvoiceNo || "",

                        AssemblerId:
                            oDashboardData.AssemblerId || "",
                        AssemblerName:
                            oDashboardData.AssemblerName || "",

                        ReqRaiseDate:
                            oDashboardData.ReqRaiseDate || ""
                    };
                }
            });

            if (!aQprNumbers.length) {

                this._oBusyDialog.close();

                MessageToast.show(
                    "No QPR numbers found"
                );

                return;
            }

            console.log(
                "QPRs to download:",
                aQprNumbers
            );

            // =========================================================
            // ALL OBJECT PAGE LINE ITEMS
            // =========================================================

            var aAllLineItems = [];
            var aAllCaseNumberRows = [];

            var fnReadCaseDimensions = function (iQprIndex) {

                // All QPRs completed
                if (iQprIndex >= aQprNumbers.length) {

                    console.log(
                        "TOTAL CASE DIMENSION RECORDS:",
                        aAllCaseNumberRows.length
                    );

                    // Create Excel with all three sheets
                    this._createQPRExcel(
                        aDashboardRows,
                        aAllLineItems,
                        aAllCaseNumberRows
                    );

                    return;
                }

                var sQprNumber = aQprNumbers[iQprIndex];
                var iSkip = 0;
                var iPageSize = 500;

                var fnReadCasePage = function () {

                    this._readOData(oModel, "/CaseDimensionSet", {

                        filters: [
                            new Filter(
                                "QprNumber",
                                FilterOperator.EQ,
                                sQprNumber
                            )
                        ],

                        urlParameters: {
                            "$top": String(iPageSize),
                            "$skip": String(iSkip)
                        },

                        success: function (oData) {

                            var aResults = oData.results || [];

                            // Add CaseDimensionSet records directly
                            aResults.forEach(function (oItem) {

                                aAllCaseNumberRows.push({
                                    QprNumber: oItem.QprNumber,
                                    NewCaseNumber: oItem.NewCaseNumber,
                                    UnitOfMeasure: oItem.UnitOfMeasure,
                                    Length: oItem.Length,
                                    Breadth: oItem.Breadth,
                                    Height: oItem.Height,
                                    GrossWeight: oItem.GrossWeight,
                                    DimensBox: oItem.DimensBox
                                });

                            });

                            // Read next page if required
                            if (aResults.length === iPageSize) {

                                iSkip += iPageSize;
                                fnReadCasePage();

                            } else {

                                console.log(
                                    "Case dimensions completed for:",
                                    sQprNumber
                                );

                                // Move to next QPR
                                fnReadCaseDimensions.call(
                                    this,
                                    iQprIndex + 1
                                );
                            }

                        }.bind(this),

                        error: function (oError) {

                            console.error(
                                "CaseDimensionSet read failed for:",
                                sQprNumber,
                                oError
                            );

                            // Continue with next QPR
                            fnReadCaseDimensions.call(
                                this,
                                iQprIndex + 1
                            );
                        }.bind(this)

                    });

                }.bind(this);

                fnReadCasePage();

            }.bind(this);

            // =========================================================
            // READ QPR ONE BY ONE
            // =========================================================

            var fnReadQPR = function (iQprIndex) {

                // -----------------------------------------------------
                // ALL QPRS COMPLETED
                // -----------------------------------------------------

                if (iQprIndex >= aQprNumbers.length) {

                    console.log(
                        "TOTAL LINE ITEMS:",
                        aAllLineItems.length
                    );

                    // Now fetch CaseDimensionSet data
                    fnReadCaseDimensions(0);

                    return;
                }

                var sQprNumber =
                    aQprNumbers[iQprIndex];

                console.log(
                    "Fetching QPR:",
                    sQprNumber
                );

                var iSkip = 0;
                var iPageSize = 500;

                // =====================================================
                // READ PAGE
                // =====================================================

                var fnReadPage = function () {

                    this._readOData(oModel, 
                        "/QPRApprvHeaderItemSet",
                        {

                            filters: [
                                new Filter(
                                    "QprNumber",
                                    FilterOperator.EQ,
                                    sQprNumber
                                )
                            ],

                            urlParameters: {

                                "$top":
                                    String(iPageSize),

                                "$skip":
                                    String(iSkip)
                            },

                            success: function (oData) {

                                var aResults =
                                    oData.results || [];

                                console.log(
                                    sQprNumber +
                                    " | Skip: " +
                                    iSkip +
                                    " | Records: " +
                                    aResults.length
                                );

                                // -------------------------------------
                                // ADD DASHBOARD DATA TO EVERY LINE ITEM
                                // -------------------------------------

                                // aResults.forEach(
                                //     function (oItem) {

                                //         var oHeader =
                                //             mDashboardData[
                                //             sQprNumber
                                //             ];

                                //         if (oHeader) {

                                //             oItem.QprNumber =
                                //                 oHeader.QprNumber;

                                //             oItem.InvoiceNo =
                                //                 oHeader.InvoiceNo;

                                //             oItem.AssemblerId =
                                //                 oHeader.AssemblerId;
                                //             oItem.AssemblerName =
                                //                 oHeader.AssemblerName;

                                //             oItem.ReqRaiseDate =
                                //                 oHeader.ReqRaiseDate;
                                //         }

                                //         aAllLineItems.push(
                                //             oItem
                                //         );
                                //     }
                                // );


                                aResults.forEach(function (oItem) {

                                    var oHeader = mDashboardData[sQprNumber];

                                    if (oHeader) {
                                        oItem.QprNumber = oHeader.QprNumber;
                                        oItem.InvoiceNo = oHeader.InvoiceNo;
                                        oItem.AssemblerId = oHeader.AssemblerId;
                                        oItem.AssemblerName = oHeader.AssemblerName;
                                        oItem.ReqRaiseDate = oHeader.ReqRaiseDate;
                                    }

                                    // =========================================
                                    // MATERIAL COST CALCULATION - EACH LINE ITEM
                                    // =========================================

                                    var sOwnership = String(oItem.Ownership || "")
                                        .trim()
                                        .toLowerCase();

                                    var sDefectType = String(oItem.DefectType || "")
                                        .trim()
                                        .toLowerCase();

                                    var fUnitCostSD = parseFloat(oItem.UnitCostSd) || 0;
                                    var fDispatchQty = parseFloat(oItem.DispatchQty) || 0;

                                    var fMaterialCost = fUnitCostSD * fDispatchQty;

                                    if (sDefectType === "reject") {

                                        oItem.TotalMatCostRe = 0;
                                        oItem.TotalMatCostAs = 0;

                                    } else if (sOwnership === "qpr responsible - re") {

                                        oItem.TotalMatCostRe = fMaterialCost;
                                        oItem.TotalMatCostAs = 0;

                                    } else if (sOwnership === "qpr responsible - assembler") {

                                        oItem.TotalMatCostRe = 0;
                                        oItem.TotalMatCostAs = fMaterialCost;

                                    } else {

                                        oItem.TotalMatCostRe = 0;
                                        oItem.TotalMatCostAs = 0;

                                    }

                                    console.log("Object Page Excel Cost:", {
                                        QprNumber: oItem.QprNumber,
                                        ItemNo: oItem.ItemNo,
                                        UnitCostSd: fUnitCostSD,
                                        DispatchQty: fDispatchQty,
                                        Ownership: oItem.Ownership,
                                        DefectType: oItem.DefectType,
                                        MaterialCostRE: oItem.TotalMatCostRe,
                                        MaterialCostAssembler: oItem.TotalMatCostAs
                                    });

                                    aAllLineItems.push(oItem);

                                });


                                if (
                                    aResults.length ===
                                    iPageSize
                                ) {

                                    iSkip =
                                        iSkip +
                                        iPageSize;

                                    fnReadPage();

                                } else {

                                    console.log(
                                        sQprNumber +
                                        " completed"
                                    );

                                    fnReadQPR.call(
                                        this,
                                        iQprIndex + 1
                                    );
                                }
                            }.bind(this),

                            error: function (oError) {

                                console.error(
                                    "Failed to fetch:",
                                    sQprNumber,
                                    oError
                                );

                                // Continue with next QPR
                                fnReadQPR.call(
                                    this,
                                    iQprIndex + 1
                                );
                            }.bind(this)
                        }
                    );
                }.bind(this);

                fnReadPage();

            }.bind(this);


            fnReadQPR(0);
        },

        _createQPRExcel: function (
            aDashboardRows,
            aLineItems,
            aCaseNumberRows
        ) {

            if (typeof window.XLSX === "undefined") {

    console.error("SheetJS library is not loaded");

    MessageToast.show("Excel library is not loaded");

    return;
}

var XLSX = window.XLSX;
            aCaseNumberRows = aCaseNumberRows || [];

            if (!aLineItems || !aLineItems.length) {

                this._oBusyDialog.close();

                MessageToast.show(
                    "No ObjectPage line items found"
                );

                return;
            }

            console.log(
                "TOTAL LINE ITEMS FOR EXCEL:",
                aLineItems.length
            );

            // =========================================================
            // EXCEL COLUMNS
            // =========================================================


            var aColumns = [
                // Dashboard fields
                { label: "QPR Number", property: "QprNumber" },
                { label: "Invoice Number", property: "InvoiceNo" },

                { label: "Assembler ID", property: "AssemblerId" },
                { label: "Assembler Name", property: "AssemblerName" },
                { label: "Request Raised By", property: "CreatedBy" },
                { label: "Request Raising Date", property: "ReqRaiseDate" },

                // Basic details
                { label: "Country", property: "Country" },
                { label: "Country Code", property: "CountryCode" },
                // { label: "Quality Remarks", property: "QualityRemarks" },
                { label: "Plant", property: "Plant" },
                { label: "Sales Claim", property: "SalesClaim" },
                { label: "Repl/Rework", property: "ReplRework" },

                // Cost and currency details
                { label: "Unit Cost by INR", property: "UnitCost" },
                { label: "Currency by INR", property: "Currency" },
                { label: "Unit Cost by SD", property: "UnitCostSd" },
                { label: "Currency by SD", property: "CurrencySd" },
                { label: "Material Cost - RE", property: "TotalMatCostRe" },
                { label: "Material Cost - Assembler", property: "TotalMatCostAs" },
                // { label: "Total Freight Cost - RE", property: "TotalFrtCostRe" },
                // { label: "Total Freight Cost - Assembler", property: "TotalFrtCostAs" },

                { label: "Defect Type", property: "DefectType" },
                { label: "Part Condition", property: "PartCond" },
                { label: "Packaging Condition", property: "PackagingCond" },
                { label: "Nature of Defect", property: "NatureDefect" },
                { label: "Remarks", property: "Remarks" },

                // Model and product details
                { label: "Model Family", property: "ModelFamily" },
                { label: "Weight/EA", property: "WeightEa" },
                // { label: "Dimension Box", property: "DimensBox" },
                { label: "Model Group", property: "ModelGroup" },
                { label: "Part Number", property: "ModelCode" },
                { label: "Model Description", property: "ModelDesc" },
                { label: "UOM", property: "Uom" },

                { label: "Commodity", property: "Commodity" },

                // Logistics details
                { label: "AWB Number", property: "AwbNumber" },
                { label: "Case Number", property: "CaseNumber" },
                { label: "Case Number - Quantity", property: "UpdCaseNumber" },
                { label: "Ownership", property: "Ownership" },
                { label: "Ownership Name", property: "OwnershipName" },
                { label: "Dispatch Date", property: "DispatchDate" },
                { label: "Dispatch Plant", property: "DispatchPlant" },
                { label: "HU Number", property: "HuNumber" },
                { label: "Mode of Transport", property: "ModeOfTrnsprt" },
                { label: "Claim Qty", property: "ClaimQty" },
                { label: "Approved Qty", property: "ApprvdQty" },
                { label: "Dispatch Qty", property: "DispatchQty" },
                { label: "Acknowledged Qty", property: "AcknldgQty" },

                // Workflow and status
                { label: "Current Step", property: "CurrentStep" },

                // Dates and assembler details
                { label: "Container Receipt Date", property: "ContRecptDate" },
                { label: "Unpack Date", property: "UnpackDate" },
                { label: "Assembler Name", property: "AssemblerName" },
                { label: "Department", property: "Department" },
                { label: "Invoice New", property: "InvoiceNew" },
                { label: "Sales Claim New", property: "SalesClaimNew" },
                { label: "Total Weight", property: "TotalWeight" },
                // { label: "Project Comments", property: "ProjectComments" },
                // { label: "Logistics Costing Remarks", property: "LogisticsCostingRemarks" },
                // { label: "Quality Head Remarks", property: "QualityHeadRemarks" },



                { label: "QPR Acceptance Remarks", property: "QprAcceptRem" },
                { label: "QPR Acceptance CKD Assembler Quality", property: "Approval1" },
                { label: "Approved Date", property: "DateApproved1" },

                { label: "Manufacturing Remarks", property: "QualityRemarks" },
                { label: "Manufacturing Quality", property: "Approval2" },
                { label: "Approved Date", property: "DateApproved2" },

                { label: "CKD Quality Remarks", property: "CkdQualityRem" },
                { label: "CKD Quality", property: "Approval3" },
                { label: "Approved Date", property: "DateApproved3" },

                { label: "ProjectTeam Remarks", property: "ProjectComments" },
                { label: "Project Team - Parts Details", property: "Approval4" },
                { label: "Approved Date", property: "DateApproved4" },

                { label: "FinanceTeam Remarks", property: "FinanceRem" },
                { label: "Finance INR Pricing", property: "FinUpdBy" },
                { label: "Approved Date", property: "FinUpdDate" },

                { label: "SparesTeam Remarks", property: "SparesRem" },
                { label: "Spares Country Pricing", property: "SparesUpdBy" },
                { label: "Approved Date", property: "SparesUpdDt" },

                { label: "ProjectTeamShipment Remarks", property: "ProjectPartsRem" },
                { label: "Project Team - Shipment Packing", property: "ProjectPartsUpdBy" },
                { label: "Approved Date", property: "ProjectPartsUpdDt" },

                { label: "DCDTransport Remarks", property: "LogisticsCostingRemarks" },
                { label: "DCD Transport Cost", property: "LogCostUpdBy" },
                { label: "Approved Date", property: "LogCostUpdDt" },

                { label: "QualityHead Remarks", property: "QualityHeadRemarks" },
                { label: "QPR Approval manufacturing Quality Head", property: "Approval5" },
                { label: "Approved Date", property: "DateApproved5" },

                { label: "DCDShipment Remarks", property: "DcdShipmentRem" },
                { label: "DCD Shipment Invoicing", property: "DcdShipmentUpdBy" },
                { label: "Approved Date", property: "DcdShipUpdDt" },

                { label: "ReceiptAcknowledgetment Remarks", property: "AcknowledgedRem" },
                { label: "Assembler Receipt Acknowledgetment", property: "AcknowledgedBy" },
                { label: "Approved Date", property: "AcknowledgedDt" }

            ];

            aLineItems.forEach(function (oItem) {
                var aMedia = Array.isArray(oItem.Images)
                    ? oItem.Images
                    : [];

                oItem.ImageAttachmentCount = aMedia.filter(function (oMedia) {
                    return oMedia.MediaType === "image";
                }).length;

                oItem.VideoAttachmentCount = aMedia.filter(function (oMedia) {
                    return oMedia.MediaType === "video";
                }).length;
            });


            // =========================================================
            // FORMAT DATES
            // =========================================================

            aLineItems.forEach(function (oItem) {

                oItem.ReqRaiseDate =
                    this._formatExcelDate(
                        oItem.ReqRaiseDate
                    );

                oItem.DispatchDate =
                    this._formatExcelDate(
                        oItem.DispatchDate
                    );

                oItem.ContRecptDate =
                    this._formatExcelDate(
                        oItem.ContRecptDate
                    );

                oItem.UnpackDate =
                    this._formatExcelDate(
                        oItem.UnpackDate
                    );

                oItem.DateApproved1 = this._formatExcelDate(oItem.DateApproved1);
                oItem.DateApproved2 = this._formatExcelDate(oItem.DateApproved2);
                oItem.DateApproved3 = this._formatExcelDate(oItem.DateApproved3);
                oItem.DateApproved4 = this._formatExcelDate(oItem.DateApproved4);
                oItem.DateApproved5 = this._formatExcelDate(oItem.DateApproved5);

            }.bind(this));


            // =========================================================
            // CREATE THREE WORKSHEETS
            // =========================================================

            // Sheet 1: List Page
            var aDashboardColumns = [
                { label: "QPR Number", property: "QprNumber" },
                { label: "Invoice Number", property: "InvoiceNo" },
                { label: "Assembler ID", property: "AssemblerId" },
                { label: "Assembler Name", property: "AssemblerName" },
                { label: "Request Raised By", property: "CreatedBy" },
                { label: "Request Raising Date", property: "ReqRaiseDate" },
                { label: "Mode of Transport", property: "ModeOfTrnsprt" },
                { label: "Material Cost - RE", property: "TotalMatCostRe" },
                { label: "Material Cost - Assembler", property: "TotalMatCostAs" },
                { label: "Freight Cost - RE", property: "TotalFrtCostRe" },
                { label: "Freight Cost - Assembler", property: "TotalFrtCostAs" },
                { label: "Total Cost - RE", property: "TotalCostRe" },
                { label: "Total Cost - Assembler", property: "TotalCostAs" },
                { label: "Current Step", property: "CurrentStep" }
            ];

            // Sheet 2: Object Page
            // Uses your existing aColumns array.

            // Sheet 3: Case Number Table
            var aCaseColumns = [
                { label: "QPR Number", property: "QprNumber" },
                { label: "New Case Number", property: "NewCaseNumber" },
                { label: "Unit Of Measure", property: "UnitOfMeasure" },
                { label: "Length", property: "Length" },
                { label: "Breadth", property: "Breadth" },
                { label: "Height", property: "Height" },
                { label: "Gross Weight - KG", property: "GrossWeight" },
                { label: "Volumetric Dimension - KG", property: "DimensBox" }
            ];

            // =========================================================
            // CONVERT DATA INTO EXCEL ROWS
            // =========================================================

            var fnCreateSheet = function (aData, aColumnConfig) {

                var aRows = [];

                // Header row
                aRows.push(
                    aColumnConfig.map(function (oColumn) {
                        return oColumn.label;
                    })
                );

                // Data rows
                (aData || []).forEach(function (oItem) {

                    aRows.push(
                        aColumnConfig.map(function (oColumn) {
                            var vValue = oItem[oColumn.property];

                            return vValue === null || vValue === undefined
                                ? ""
                                : vValue;
                        })
                    );

                });

                return XLSX.utils.aoa_to_sheet(aRows);
            };

            // =========================================================
            // CREATE WORKBOOK
            // =========================================================

            var oWorkbook = XLSX.utils.book_new();

            // Sheet 1 - List Page
            var oListSheet = fnCreateSheet(
                aDashboardRows,
                aDashboardColumns
            );

            XLSX.utils.book_append_sheet(
                oWorkbook,
                oListSheet,
                "List Page"
            );

            // Sheet 2 - Object Page
            var oObjectSheet = fnCreateSheet(
                aLineItems,
                aColumns
            );

            XLSX.utils.book_append_sheet(
                oWorkbook,
                oObjectSheet,
                "Object Page"
            );

            // Sheet 3 - Case Number Table
            var oCaseSheet = fnCreateSheet(
                aCaseNumberRows,
                aCaseColumns
            );

            XLSX.utils.book_append_sheet(
                oWorkbook,
                oCaseSheet,
                "CaseNumber Table"
            );

            // =========================================================
            // DOWNLOAD EXCEL
            // =========================================================

            try {

                XLSX.writeFile(
                    oWorkbook,
                    "QPR_Dashboard_Report.xlsx"
                );

                MessageToast.show(
                    "Excel downloaded successfully with 3 sheets"
                );

            } catch (oError) {

                console.error("Excel Export Error:", oError);

                MessageToast.show("Excel download failed");

            } finally {

                this._oBusyDialog.close();

            }

        },

        _formatExcelDate: function (vDate) {

            if (!vDate) {
                return "";
            }

            var oDate;

            if (vDate instanceof Date) {

                oDate = vDate;

            } else if (typeof vDate === "string") {

                var aMatch = vDate.match(/\/Date\((\d+)\)\//);

                if (aMatch) {
                    oDate = new Date(parseInt(aMatch[1], 10));
                } else {
                    oDate = new Date(vDate);
                }

            } else {

                oDate = new Date(vDate);
            }

            if (isNaN(oDate.getTime())) {
                return "";
            }

            var sDay = String(oDate.getDate()).padStart(2, "0");
            var sMonth = String(oDate.getMonth() + 1).padStart(2, "0");
            var sYear = String(oDate.getFullYear()).slice(-2);

            return sDay + "/" + sMonth + "/" + sYear;
        },

        onSearch: function (oEvent) {

            var sValue = oEvent.getParameter("newValue") ||
                oEvent.getParameter("query");

            var oPendingBinding = this.byId("pendingTable").getBinding("items");
            var oCompletedBinding = this.byId("completedTable").getBinding("items");
            var oRejectedBinding = this.byId("rejectedTable").getBinding("items");

            if (!sValue) {

                if (oPendingBinding) {
                    oPendingBinding.filter([]);
                }

                if (oCompletedBinding) {
                    oCompletedBinding.filter([]);
                }

                if (oRejectedBinding) {
                    oRejectedBinding.filter([]);
                }

                return;
            }

            var oFilter = new Filter({
                filters: [
                    new Filter("QprNumber", FilterOperator.Contains, sValue),
                    new Filter("InvoiceNo", FilterOperator.Contains, sValue)
                ],
                and: false
            });

            // Apply to BOTH tables
            if (oPendingBinding) {
                oPendingBinding.filter([oFilter]);
            }

            if (oCompletedBinding) {
                oCompletedBinding.filter([oFilter]);
            }
            if (oRejectedBinding) {
                oRejectedBinding.filter([oFilter]);
            }

        },

    });

});