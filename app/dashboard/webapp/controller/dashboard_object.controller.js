sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/m/MessageToast",
    "sap/ui/export/Spreadsheet"
], function (Controller,JSONModel,Filter,FilterOperator,MessageToast,Spreadsheet) {
    "use strict";
    return Controller.extend("ns.dashboard.controller.dashboard_object", {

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


        onInit: function () {
            this.getView().setModel(new JSONModel([]), "selectedQPR");
            this.getOwnerComponent().getRouter().getRoute("RouteDashboardObject").attachPatternMatched(this._onObjectMatched, this);
        },

        _onObjectMatched: function (oEvent) {
            var oArgs = oEvent.getParameter("arguments");
            this.loadData(decodeURIComponent(oArgs.qpr), decodeURIComponent(oArgs.invoice), decodeURIComponent(oArgs.claim));
        },

        loadData: function (sQprNumber, sInvoice, sClaim) {

            var oModel = this.getView().getModel();

            this._readOData(oModel, "/QPRApprvHeaderItemSet", {

                filters: [new Filter("QprNumber", FilterOperator.EQ, sQprNumber), new Filter("InvoiceNo", FilterOperator.EQ, sInvoice), new Filter("SalesClaim", FilterOperator.EQ, sClaim)],

                success: function (oData) {

                    console.log("QPRApprvHeaderItemSet Data");
                    console.table(oData.results);

oData.results.forEach(function (oItem) {
    oItem.Images = [];
    oItem.MediaLoading = true;
});


oData.results.forEach(function (oItem) {

    var sOwnership = (oItem.Ownership || "").trim().toLowerCase();
    var sDefectType = (oItem.DefectType || "").trim().toLowerCase();

    // Calculate separately for each line item
    var fUnitCostSD = parseFloat(oItem.UnitCostSd) || 0;
    var fDispatchQty = parseFloat(oItem.DispatchQty) || 0;

    var fMaterialCost = fUnitCostSD * fDispatchQty;

    // Apply Defect Type and Ownership conditions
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

    console.log("Line Item Material Cost:", {
        ItemNo: oItem.ItemNo,
        Ownership: oItem.Ownership,
        DefectType: oItem.DefectType,
        UnitCostSd: fUnitCostSD,
        DispatchQty: fDispatchQty,
        MaterialCost: fMaterialCost,
        MaterialCostRE: oItem.TotalMatCostRe,
        MaterialCostAssembler: oItem.TotalMatCostAs
    });

});


this.getView().setModel(new JSONModel(oData.results), "itemModel");
                    var oTable = this.byId("qprTable");

                    setTimeout(function () {

                        var aItems = oTable.getItems();

                        aItems.forEach(function (oItem, i) {

                            var bApproval = oData.results[i].ApprovalFlag;

                            if (bApproval === true) {
                                oItem.addStyleClass("qprRowApproved");
                            } else {
                                oItem.addStyleClass("qprRowRejected");
                            }
                        });

                    }, 200);

                    this._loadImages(sQprNumber, sInvoice, sClaim);

                }.bind(this),

                error: function (oError) {
                    console.log(oError);
                }

            });

        },

        getRowClass: function (vApprovalFlag) {

            console.log("ApprovalFlag =", vApprovalFlag, typeof vApprovalFlag);

            if (vApprovalFlag === true)
                return "qprRowApproved";

            if (vApprovalFlag === false)
                return "qprRowRejected";

            return "";
        },

        _loadImages: function (sQPR, sInvoice, sClaim) {
            var oModel = this.getView().getModel();
            var oItemModel = this.getView().getModel("itemModel");

            this._readOData(oModel, "/QPRDocumentSet", {
                filters: [
                    new Filter("QprNumber", FilterOperator.EQ, sQPR),
                    new Filter("InvoiceNo", FilterOperator.EQ, sInvoice),
                    new Filter("SalesClaim", FilterOperator.EQ, sClaim)
                ],

                success: function (oData) {
                    var aItems = oItemModel.getData();
                    var oMediaMap = {};

                    (oData.results || []).forEach(function (oDoc) {
                        var sItemNo = JSON.stringify([oDoc.InvoiceNo, oDoc.SalesClaim, String(oDoc.ItemNum).trim()]);
                        var sMimeType = (oDoc.Mimetype || "").toLowerCase();

                        // Identify image or video
                        if (sMimeType.indexOf("image/") === 0) {
                            oDoc.MediaType = "image";
                        } else if (sMimeType.indexOf("video/") === 0) {
                            oDoc.MediaType = "video";
                        } else {
                            oDoc.MediaType = "other";
                        }

                        // Decode Base64 content
                        // Media is streamed through the V4 media property URL.

                        if (!oMediaMap[sItemNo]) {
                            oMediaMap[sItemNo] = [];
                        }

                        oMediaMap[sItemNo].push(oDoc);
                    }.bind(this));

                    aItems.forEach(function (oItem) {

    var sItemNo = JSON.stringify([oItem.InvoiceNo, oItem.SalesClaim, String(oItem.ItemNo).trim()]);

    oItem.Images = oMediaMap[sItemNo] || [];

    // Stop busy indicator only for this image field
    oItem.MediaLoading = false;

});

oItemModel.setData(aItems);
oItemModel.refresh(true);

                    // aItems.forEach(function (oItem) {
                    //     var sItemNo = JSON.stringify([oItem.InvoiceNo, oItem.SalesClaim, String(oItem.ItemNo).trim()]);
                    //     oItem.Images = oMediaMap[sItemNo] || [];
                    // });

                    // oItemModel.setData(aItems);
                    // oItemModel.refresh(true);

                    console.log("Images and videos loaded:", oMediaMap);
                }.bind(this),

                error: function (oError) {

    console.error("Failed to load media:", oError);

    var aItems = oItemModel.getData();

    aItems.forEach(function (oItem) {
        oItem.MediaLoading = false;
    });

    oItemModel.refresh(true);

    MessageToast.show("Failed to load images and videos");
}
            });
        },

        // _loadImages: function (sQPR, sInvoice, sClaim) {

        //     var oModel = this.getView().getModel();
        //     var oItemModel = this.getView().getModel("itemModel");

        //     this._readOData(oModel, "/QPRDocumentSet", {

        //         filters: [new Filter("QprNumber", FilterOperator.EQ, sQPR)],

        //         success: function (oData) {
        //             console.log(oData);

        //             var aItems = oItemModel.getData();
        //             var oImageMap = {};

        //             (oData.results || []).forEach(function (oDoc) {

        //                 var sItemNo = JSON.stringify([oDoc.InvoiceNo, oDoc.SalesClaim, String(oDoc.ItemNum).trim()]);
        //                 console.log(oDoc)

        //                 // Media is streamed through the V4 media property URL.

        //                 if (!oImageMap[sItemNo])
        //                     oImageMap[sItemNo] = [];

        //                 oImageMap[sItemNo].push(oDoc);

        //             }.bind(this));

        //             aItems.forEach(function (oItem) {

        //                 var sItemNo = JSON.stringify([oItem.InvoiceNo, oItem.SalesClaim, String(oItem.ItemNo).trim()]);
        //                 oItem.Images = oImageMap[sItemNo] || [];

        //             });

        //             oItemModel.setData(aItems);
        //             oItemModel.refresh(true);
        //             // oItemModel.refresh(true);

        //         }.bind(this),

        //         error: function () {
        //             MessageToast.show("Failed to load images");
        //         }
        //     });

        // },

        isMediaLoaded: function (bLoading) {
    return !bLoading;
},

        _decodeImage: function (sValue) {

            if (!sValue)
                return "";

            try {

                var sLevel1 = atob(sValue).trim();

                if (/^[A-Za-z0-9+/=\r\n]+$/.test(sLevel1)) {

                    try {
                        var sLevel2 = atob(sLevel1);
                        return btoa(sLevel2);

                    } catch (e) {
                        return sLevel1;
                    }
                }
                return sLevel1;
            } catch (e) {
                console.error("Image Decode Error:", e);
                return "";
            }
        },


        getFirstImage: function (aImages) {
            if (!aImages || !aImages.length) {
                return "";
            }

            var oDoc = aImages.find(function (oItem) {
                return oItem.MediaType === "image";
            });

            if (!oDoc) {
                return "";
            }

            return this._getMediaSrc(oDoc);
        },

        _getMediaSrc: function (oDoc) {
            if (!oDoc) {
                return "";
            }

            if (oDoc.MediaUrl) { return oDoc.MediaUrl; }
            var sValue = oDoc.DecodedValue || oDoc.Value || "";
            var sMimeType = oDoc.Mimetype || "application/octet-stream";

            if (!sValue) {
                return "";
            }

            return "data:" + sMimeType + ";base64," + sValue;
        },

        hasVideo: function (aImages) {
            return !!(aImages && aImages.some(function (oDoc) {
                return oDoc.MediaType === "video";
            }));
        },

        hasImage: function (aImages) {
    return !!(aImages && aImages.some(function (oDoc) {
        return oDoc.MediaType === "image";
    }));
},

isVideoOnly: function (aImages) {
    if (!aImages || !aImages.length) {
        return false;
    }
    var bHasImage = aImages.some(function (o) { return o.MediaType === "image"; });
    var bHasVideo = aImages.some(function (o) { return o.MediaType === "video"; });
    return bHasVideo && !bHasImage;
},

        getVideoCount: function (aImages) {
            if (!aImages || !aImages.length) {
                return "";
            }

            var iCount = aImages.filter(function (oDoc) {
                return oDoc.MediaType === "video";
            }).length;

            return iCount > 0 ? "Videos: " + iCount : "";
        },

        // getFirstImage: function (aImages) {

        //     if (!aImages || !aImages.length)
        //         return "";

        //     var oDoc = aImages[0];
        //     return "data:" + (oDoc.Mimetype || "image/jpeg") + ";base64," + (oDoc.DecodedValue || "");
        // },

        // getRemainingCount: function (aImages) {

        //     if (!aImages || aImages.length <= 1)
        //         return "";

        //     return "+" + (aImages.length - 1);
        // },

        getRemainingCount: function (aImages) {
    if (!aImages || !aImages.length) {
        return "";
    }
    var iImages = aImages.filter(function (o) { return o.MediaType === "image"; }).length;
    return iImages > 1 ? "+" + (iImages - 1) : "";
},


onImagePreviewAll: function (oEvent) {
    var oCtx = oEvent.getSource().getBindingContext("itemModel");

    if (!oCtx) {
        MessageToast.show("Could not find row context.");
        return;
    }

    var oRow = oCtx.getObject();
    var aMedia = oRow.Images || [];
    var oDialog = this.byId("DashBoardImagePreviewDialog");

    if (!aMedia.length) {
        MessageToast.show("No attachments found for this item.");
        return;
    }

    oDialog.removeAllContent();

    aMedia.forEach(function (oDoc, iIndex) {

        var sSrc = this._getMediaSrc(oDoc);

        if (!sSrc) {
            return;
        }

        var sFileName = oDoc.FileName ||
            oDoc.Filename ||
            oDoc.DocumentId ||
            ("Attachment_" + (iIndex + 1));

        if (oDoc.MediaType === "image") {

            // Image preview
            var oImage = new sap.m.Image({
                src: sSrc,
                width: "100%",
                decorative: false
            });

            // Image download button
            var oDownloadButton = new sap.m.Button({
                text: "Download Image",
                icon: "sap-icon://download",
                type: "Emphasized",
                press: function () {
                    this.downloadMedia(sSrc, sFileName, oDoc.Mimetype);
                }.bind(this)
            });

            oDialog.addContent(
                new sap.m.VBox({
                    width: "100%",
                    alignItems: "Center",
                    items: [
                        oImage,
                        oDownloadButton
                    ]
                }).addStyleClass("sapUiSmallMarginBottom")
            );

        } else if (oDoc.MediaType === "video") {

            var oVideo = new sap.ui.core.HTML({
                content:
                    '<video controls preload="metadata" style="width:100%;max-height:320px;" ' +
                    'src="' + sSrc.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '">' +
                    'Your browser does not support video playback.' +
                    '</video>'
            });

            oDialog.addContent(oVideo);
        }

    }, this);

    oDialog.setTitle("Uploaded Images and Videos");
    oDialog.open();
},


downloadMedia: function (sSrc, sFileName, sMimeType) {

    if (!sSrc) {
        MessageToast.show("Image not available for download.");
        return;
    }

    var sExtension = "jpg";

    if (sMimeType) {
        var sMime = sMimeType.toLowerCase();

        if (sMime.indexOf("png") !== -1) {
            sExtension = "png";
        } else if (sMime.indexOf("jpeg") !== -1) {
            sExtension = "jpg";
        } else if (sMime.indexOf("gif") !== -1) {
            sExtension = "gif";
        } else if (sMime.indexOf("webp") !== -1) {
            sExtension = "webp";
        }
    }

    // Add extension if missing
    if (!/\.[a-z0-9]+$/i.test(sFileName)) {
        sFileName += "." + sExtension;
    }

    var oLink = document.createElement("a");

    oLink.href = sSrc;
    oLink.download = sFileName;

    document.body.appendChild(oLink);
    oLink.click();
    document.body.removeChild(oLink);

    MessageToast.show("Image download started.");
},




//         onImagePreviewAll: function (oEvent) {
//             var oCtx = oEvent.getSource().getBindingContext("itemModel");

//             if (!oCtx) {
//                 MessageToast.show("Could not find row context.");
//                 return;
//             }

//             var oRow = oCtx.getObject();
//             var aMedia = oRow.Images || [];
//             var oDialog = this.byId("DashBoardImagePreviewDialog");

//             if (!aMedia.length) {
//                 MessageToast.show("No attachments found for this item.");
//                 return;
//             }

//             oDialog.removeAllContent();

//             aMedia.forEach(function (oDoc) {
//                 var sSrc = this._getMediaSrc(oDoc);

//                 if (!sSrc) {
//                     return;
//                 }

//                 if (oDoc.MediaType === "image") {
//                     oDialog.addContent(
//                         new sap.m.Image({
//                             src: sSrc,
//                             width: "100%",
//                             decorative: false
//                         }).addStyleClass("sapUiSmallMarginBottom")
//                     );
//                 } else if (oDoc.MediaType === "video") {
//     oDialog.addContent(
//         new sap.ui.core.HTML({
//             content:
//                 '<video controls preload="metadata" style="width:100%;max-height:320px;" ' +
//                 'src="' + sSrc.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '">' +
//                 'Your browser does not support video playback.' +
//                 '</video>'
//         }).addStyleClass("sapUiSmallMarginBottom")
//     );
// }
//             }, this);

//             oDialog.setTitle("Uploaded Images and Videos");
//             oDialog.open();
//         },


        // onImagePreviewAll: function (oEvent) {
        //     var oCtx = oEvent.getSource().getBindingContext("itemModel");

        //     if (!oCtx) {
        //         sap.m.MessageToast.show("Could not find row context.");
        //         return;
        //     }

        //     var oRow = oCtx.getObject();
        //     var aImages = oRow.Images || [];
        //     var oDialog = this.byId("DashBoardImagePreviewDialog");

        //     console.log("Images attached to this row:", aImages);

        //     if (aImages.length === 0) {
        //         sap.m.MessageToast.show("No images found for this item.");
        //         return;
        //     }

        //     oDialog.removeAllContent();

        //     aImages.forEach(function (oDoc) {

        //         var sImageSrc = "";
        //         if (oDoc.DecodedValue) {
        //             sImageSrc = "data:" + (oDoc.Mimetype || "image/jpeg") + ";base64," + oDoc.DecodedValue;
        //         } else if (oDoc.Value) {
        //             sImageSrc = "data:" + (oDoc.Mimetype || "image/jpeg") + ";base64," + oDoc.Value;
        //         } else {
        //             console.error("Missing Value/DecodedValue for Document:", oDoc.DocumentId);
        //             sImageSrc = "";
        //         }

        //         if (sImageSrc) {
        //             oDialog.addContent(new sap.m.Image({ width: "100%", src: sImageSrc }).addStyleClass("sapUiSmallMarginBottom"));
        //         }
        //     });

        //     oDialog.open();
        // },


        // onClosePreview: function () {
        //     this.byId("DashBoardImagePreviewDialog").close();
        // },

        onClosePreview: function () {
    var oDialog = this.byId("DashBoardImagePreviewDialog");
    oDialog.removeAllContent();   // destroys the <video> so audio stops
    oDialog.close();
},

        formatDate: function (vDate) {

            if (!vDate)
                return "";

            var oDate = new Date(vDate);

            return String(oDate.getDate()).padStart(2, "0") + "/" + String(oDate.getMonth() + 1).padStart(2, "0") + "/" + oDate.getFullYear();
        },

        onNavBack: function () {
            this.getOwnerComponent().getRouter().navTo("RouteDashboardMain");
        }

    });
});