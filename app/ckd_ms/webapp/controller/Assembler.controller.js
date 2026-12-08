sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageToast",
    "sap/m/MessageBox",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/ui/core/BusyIndicator",
    "sap/m/PDFViewer"
], function (Controller, JSONModel, MessageToast, MessageBox, Filter, FilterOperator, BusyIndicator, PDFViewer) {
    "use strict";

    async function readV4(oModel, sPath, aFilters) {
        var oBinding = oModel.bindList(sPath, null, null, aFilters);
        try {
            var aRows = [];
            var iStart = 0;
            var iPageSize = 200;
            while (true) {
                var aContexts = await oBinding.requestContexts(iStart, iPageSize);
                aContexts.forEach(function (oContext) {
                    aRows.push(Object.assign({}, oContext.getObject()));
                });
                iStart += aContexts.length;
                if (!aContexts.length || (oBinding.isLengthFinal() && iStart >= oBinding.getLength())) {
                    break;
                }
            }
            return aRows;
        } finally {
            oBinding.destroy();
        }
    }

    return Controller.extend("ns.ckdms.controller.Assembler", {
        onInit: function () {
            var oViewModel = new JSONModel({
                assemblerList: [],
                qprList: [],
                salesOrderList: [],
                currencyList: [],
                allRoleData: [],
                selectedAssemblerId: "",
                selectedAssemblerDisplay: "",
                selectedQPR: "",
                selectedInvoice: "",
                selectedSO: "",
                remarks: "",
                lineItems: [],
                TotalFrtCostRe: "0.000",
                TotalFrtCostAs: "0.000",
                TotalMatCostRe: "0.000",
                TotalMatCostAs: "0.000",
                TotalCostRe: "0.000",
                TotalCostAs: "0.000",
                attachmentList: [],
                attachmentCount: 0
            });
            this.getView().setModel(oViewModel, "viewModel");
            this.loginEmail = "";
            if (sap.ushell && sap.ushell.Container) {
                this.loginEmail = sap.ushell.Container
                    .getService("UserInfo")
                    .getUser()
                    .getEmail();
                console.log("Logged In User:", this.loginEmail);
                this._loadQPRData();
            }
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
        formatSAPDate: function (oDate, sField) {
            if (!oDate) { return null; }
            var oModel = this.getView().getModel();
            var oProperty = oModel.getMetaModel().getObject("/QPRApprvHeaderItemSet/" + sField);
            if (oProperty && oProperty.$Type === "Edm.Date" &&
                typeof oDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(oDate)) {
                return oDate;
            }
            var aLegacy = typeof oDate === "string" && oDate.match(/^\/Date\((-?\d+)(?:[+-]\d{4})?\)\/$/);
            var oValue = aLegacy ? new Date(Number(aLegacy[1])) : new Date(oDate);
            var sISO = oValue.toISOString();
            return oProperty && oProperty.$Type === "Edm.Date" ? sISO.slice(0, 10) : sISO;
        },
        onSOChange: function (oEvent) {
            var sSO = oEvent.getSource().getSelectedKey();
            var oVM = this.getView().getModel("viewModel");
            var aData = oVM.getProperty("/allRoleData") || [];
            var oMatch = aData.find(function (oItem) {
                return oItem.SalesOrder === sSO;
            });
            if (oMatch) {
                oVM.setProperty("/selectedSO", oMatch.SalesOrder);
                oVM.setProperty("/selectedQPR", oMatch.QprNumber);
            }
        },
        onQPRChange: function (oEvent) {
            var sQPR =
                oEvent.getSource().getSelectedKey();
            var oVM =
                this.getView().getModel("viewModel");
            var aQPRData =
                oVM.getProperty("/qprList") || [];
            var oMatch = aQPRData.find(function (oItem) {
                return String(oItem.QprNumber) ===
                    String(sQPR);
            });
            if (oMatch) {
                oVM.setProperty(
                    "/selectedQPR",
                    oMatch.QprNumber || ""
                );
                // Automatically fill Invoice
                oVM.setProperty(
                    "/selectedInvoice",
                    oMatch.InvoiceNo || ""
                );
                // Automatically fill Sales Order
                oVM.setProperty(
                    "/selectedSO",
                    oMatch.SalesOrder || ""
                );
                oVM.setProperty(
                    "/selectedAssemblerId",
                    oMatch.AssemblerId || ""
                );
            }
        },
        onAssemblerChange: function (oEvent) {

            var oCombo = oEvent.getSource();
            var sAssemblerId = oCombo.getSelectedKey();
            var oVM = this.getView().getModel("viewModel");

            var aAssemblerList = oVM.getProperty("/assemblerList") || [];

            var oSelectedAssembler = aAssemblerList.find(function (oItem) {
                return String(oItem.AssemblerId) === String(sAssemblerId);
            });

            if (!oSelectedAssembler) {

                oVM.setProperty("/selectedAssemblerId", "");
                oVM.setProperty("/selectedAssemblerDisplay", "");

                oVM.setProperty("/selectedQPR", "");
                oVM.setProperty("/selectedInvoice", "");
                oVM.setProperty("/selectedSO", "");
                oVM.setProperty("/qprList", []);

                return;
            }

            // Store only Assembler ID for backend processing
            oVM.setProperty(
                "/selectedAssemblerId",
                oSelectedAssembler.AssemblerId
            );

            // Display Assembler ID + Name in ComboBox
            oVM.setProperty(
                "/selectedAssemblerDisplay",
                oSelectedAssembler.AssemblerId + " - " +
                oSelectedAssembler.AssemblerName
            );

            // Clear dependent fields
            oVM.setProperty("/selectedQPR", "");
            oVM.setProperty("/selectedInvoice", "");
            oVM.setProperty("/selectedSO", "");
            oVM.setProperty("/qprList", []);

            // Load QPRs for selected assembler
            this._loadQPRForAssembler(oSelectedAssembler.AssemblerId);
        },
        // onAssemblerChange: function (oEvent) {
        //     var oCombo = oEvent.getSource();
        //     var sAssemblerId = oCombo.getSelectedKey();
        //     var oVM = this.getView().getModel("viewModel");
        //     if (!sAssemblerId) {
        //         return;
        //     }
        //     oVM.setProperty("/selectedAssemblerId", sAssemblerId + " - "+ );
        //     // Wait until ComboBox finishes rendering
        //     setTimeout(function () {
        //         oCombo.setValue(sAssemblerId);
        //     }, 0);
        //     oVM.setProperty("/selectedQPR", "");
        //     oVM.setProperty("/selectedInvoice", "");
        //     oVM.setProperty("/selectedSO", "");
        //     oVM.setProperty("/qprList", []);
        //     this._loadQPRForAssembler(sAssemblerId);
        // },
        // onAssemblerChange: function (oEvent) {
        //     var sAssemblerId =
        //         oEvent.getSource().getSelectedKey();
        //     var oVM =
        //         this.getView().getModel("viewModel");
        //     console.log(
        //         "Selected Assembler ID:",
        //         sAssemblerId
        //     );
        //     oVM.setProperty("/selectedQPR", "");
        //     oVM.setProperty("/selectedInvoice", "");
        //     oVM.setProperty("/selectedSO", "");
        //     oVM.setProperty("/qprList", []);
        //     if (!sAssemblerId) {
        //         return;
        //     }
        //     this._loadQPRForAssembler(sAssemblerId);
        // },
        _loadQPRForAssembler: function (sAssemblerId) {
            var oVM =
                this.getView().getModel("viewModel");
            var aAllData =
                oVM.getProperty("/allRoleData") || [];
            var aQPRData = aAllData.filter(function (oItem) {
                return String(oItem.AssemblerId) ===
                    String(sAssemblerId);
            });
            console.log(
                "QPRs for Assembler:",
                sAssemblerId,
                aQPRData
            );
            oVM.setProperty(
                "/qprList",
                aQPRData
            );
            // Do NOT select QPR automatically
            oVM.setProperty(
                "/selectedQPR",
                ""
            );
            // Clear dependent fields
            oVM.setProperty(
                "/selectedInvoice",
                ""
            );
            oVM.setProperty(
                "/selectedSO",
                ""
            );
        },
        _loadQPRData: function () {
            var oModel = this.getView().getModel();
            var oVM = this.getView().getModel("viewModel");
            if (!oModel) {
                console.error("Model not found on view.");
                return;
            }
            var sEmailToUse = this.loginEmail;
            if (!sEmailToUse) {
                MessageToast.show(
                    "Unable to get logged-in user email"
                );
                return;
            }

            var aFilters = [
                new Filter("Mail", FilterOperator.EQ, sEmailToUse),
                new Filter("Step", FilterOperator.EQ, "12")
            ];

            // STEP 1: Read Role data
            readV4(oModel, "/Role_QPRNumberSet", aFilters).then(function (oRoleData) {
                    var aRoleData =
                        oRoleData || [];
                    console.log(
                        "Assembler Role Data:",
                        aRoleData
                    );
                    if (aRoleData.length === 0) {
                        MessageToast.show(
                            "No role data found"
                        );
                        return;
                    }
                    // STEP 2: Read QPR Header
                    readV4(oModel, "/QPRHeaderSet", []).then(function (oHeaderData) {
                            var aHeaderData =
                                oHeaderData || [];
                            console.log(
                                "QPR Header Data:",
                                aHeaderData
                            );
                            // STEP 3: Merge Role + Header
                            var aMergedData = [];
                            aRoleData.forEach(function (oRole) {
                                var oHeader =
                                    aHeaderData.find(function (oHeader) {
                                        if (
                                            String(oHeader.QprNumber) !==
                                            String(oRole.QprNumber)
                                        ) {
                                            return false;
                                        }
                                        // Match Sales Order
                                        if (
                                            oHeader.SalesClaim &&
                                            oRole.SalesOrder
                                        ) {
                                            return String(
                                                oHeader.SalesClaim
                                            ) === String(
                                                oRole.SalesOrder
                                            );
                                        }
                                        return true;
                                    });
                                if (oHeader) {
                                    aMergedData.push({
                                        QprNumber:
                                            oRole.QprNumber || "",
                                        SalesOrder:
                                            oRole.SalesOrder || "",
                                        AssemblerId:
                                            oHeader.AssemblerId || "",
                                        InvoiceNo:
                                            oHeader.InvoiceNo || "",
                                        AssemblerName:
                                            oHeader.AssemblerName || "",
                                        Currency:
                                            oRole.Currency || "",
                                        ModeOfTrnsprt:
                                            oRole.ModeOfTrnsprt || "",
                                        Mail:
                                            oRole.Mail ||
                                            sEmailToUse
                                    });
                                }
                            });
                            console.log(
                                "Assembler Merged Data:",
                                aMergedData
                            );
                            // Store complete mapping
                            oVM.setProperty(
                                "/allRoleData",
                                aMergedData
                            );
                            // STEP 4: Create unique Assembler list
                            var oAssemblerMap = {};
                            aMergedData.forEach(function (oItem) {
                                if (
                                    oItem.AssemblerId &&
                                    String(oItem.AssemblerId).trim() !== ""
                                ) {
                                    var sAssemblerId =
                                        String(oItem.AssemblerId);
                                    oAssemblerMap[sAssemblerId] = {
                                        AssemblerId: sAssemblerId,
                                        AssemblerName: oItem.AssemblerName || ""
                                    };
                                }
                            });
                            var aAssemblerList =
                                Object.keys(oAssemblerMap).map(
                                    function (sKey) {
                                        return oAssemblerMap[sKey];
                                    }
                                );
                            // STEP 5: Set model
                            oVM.setProperty(
                                "/assemblerList",
                                aAssemblerList
                            );
                            oVM.setProperty(
                                "/qprList",
                                []
                            );
                            oVM.setProperty(
                                "/salesOrderList",
                                []
                            );
                            oVM.setProperty(
                                "/selectedAssemblerId",
                                ""
                            );

                            oVM.setProperty(
                                "/selectedAssemblerDisplay",
                                ""
                            );
                            oVM.setProperty(
                                "/selectedQPR",
                                ""
                            );
                            oVM.setProperty(
                                "/selectedInvoice",
                                ""
                            );
                            oVM.setProperty(
                                "/selectedSO",
                                ""
                            );
                            console.log(
                                "Assembler List:",
                                aAssemblerList
                            );
                        }.bind(this)).catch(function (oError) {
                            console.error(
                                "QPRHeaderSet Error:",
                                oError
                            );
                            MessageToast.show(
                                "Failed to load QPR Header data"
                            );
                        });
                }.bind(this)).catch(function (oError) {
                    console.error(
                        "Role_QPRNumberSet Error:",
                        oError
                    );
                    MessageToast.show(
                        "Failed to load role data"
                    );
                });
        },
        onAfterRendering: function () {
            if (this._dataLoaded) {
                return;
            }
            this._dataLoaded = true;
            this._loadQPRData();
        },
        onGoPress: function () {
            var oVM = this.getView().getModel("viewModel");
            var sAssemblerId = oVM.getProperty("/selectedAssemblerId");
            var sQPR = oVM.getProperty("/selectedQPR");
            var sInvoice = oVM.getProperty("/selectedInvoice");
            var sSO = oVM.getProperty("/selectedSO");

            console.log("Assembler ID:", sAssemblerId);
            console.log("QPR:", sQPR);
            console.log("Invoice:", sInvoice);
            console.log("Sales Order:", sSO);

            if (!sAssemblerId) {
                MessageToast.show("Select Assembler ID");
                return;
            }
            if (!sQPR) {
                MessageToast.show("Select QPR Number");
                return;
            }
            if (!sInvoice || !sSO) {
                MessageToast.show("Invoice Number or Sales Order not available");
                return;
            }

            var oModel = this.getView().getModel();
            var aFilters = [
                new Filter("QprNumber", FilterOperator.EQ, sQPR)
            ];

            // ============================================================
            // SHOW BUSY INDICATOR
            // ============================================================
            BusyIndicator.show(0);

            // 1. Wrap the Header/Line Items fetch in a Promise
            var pHeader = new Promise(function (resolve) {
                readV4(oModel, "/QPRApprvHeaderItemSet", aFilters).then(function (oData) {
                        console.log("QPRApprvHeaderItemSet:", oData);
                        oData.forEach(function (oRow) {
                            oRow.Currency = oRow.Currency || "";
                            oRow.CurrencySd = oRow.CurrencySd || "";
                            oRow.UnitCost = oRow.UnitCost || "";
                            oRow.UnitOfMeasure = oRow.UnitOfMeasure || "";
                        });

                        oVM.setProperty("/lineItems", oData);
                        if (oData.length > 0) {
                            oVM.setProperty("/createdBy", oData[0].CreatedBy || "");
                        }

                        if (oData.length > 0) {
                            var oHeader = oData[0];
                            var fFreightRe = parseFloat(oHeader.TotalFrtCostRe) || 0;
                            var fFreightAs = parseFloat(oHeader.TotalFrtCostAs) || 0;
                            var fMaterialRe = parseFloat(oHeader.TotalMatCostRe) || 0;
                            var fMaterialAs = parseFloat(oHeader.TotalMatCostAs) || 0;

                            oVM.setProperty("/TotalFrtCostRe", fFreightRe.toFixed(3));
                            oVM.setProperty("/TotalFrtCostAs", fFreightAs.toFixed(3));
                            oVM.setProperty("/TotalMatCostRe", fMaterialRe.toFixed(3));
                            oVM.setProperty("/TotalMatCostAs", fMaterialAs.toFixed(3));
                            oVM.setProperty("/TotalCostRe", (fFreightRe + fMaterialRe).toFixed(3));
                            oVM.setProperty("/TotalCostAs", (fFreightAs + fMaterialAs).toFixed(3));
                        } else {
                            oVM.setProperty("/TotalFrtCostRe", "0.000");
                            oVM.setProperty("/TotalFrtCostAs", "0.000");
                            oVM.setProperty("/TotalMatCostRe", "0.000");
                            oVM.setProperty("/TotalMatCostAs", "0.000");
                            oVM.setProperty("/TotalCostRe", "0.000");
                            oVM.setProperty("/TotalCostAs", "0.000");
                        }
                        MessageToast.show(oData.length + " records loaded");
                        resolve(); // Resolve promise on success
                    }.bind(this)).catch(function (oError) {
                        console.error(oError);
                        MessageToast.show("Failed to load data");
                        resolve(); // Resolve promise on error so the loader still hides
                    });
            }.bind(this));

            // 2. Wrap the Attachments fetch in a Promise
            var pDocs = new Promise(function (resolve) {
                var aDocFilters = [
                    new Filter("QprNumber", FilterOperator.EQ, sQPR)
                ];

                readV4(oModel, "/QPRDocumentSet", aDocFilters).then(function (oDocData) {
                        console.log("QPRDocumentSet:", oDocData);
                        var aDocs = oDocData || [];

                        // FILTER: Only keep attachments where ItemNum is "00"
                        var aFilteredDocs = aDocs.filter(function (oDoc) {
                            return String(oDoc.ItemNum || "").trim() === "00";
                        });

                        // Map the filtered Base64 'Value' property into a Data URL for the UI
                        var aMappedDocs = aFilteredDocs.map(function (oDoc) {

                            var sFileName = oDoc.Filename || oDoc.FileName || "Attachment";
                            var sMimeType = (oDoc.Mimetype || oDoc.MimeType || "").toLowerCase();

                            // STRICT FALLBACK: Determine mimetype from extension
                            var sExt = sFileName.split('.').pop().toLowerCase();
                            if (sExt === "png") sMimeType = "image/png";
                            else if (sExt === "jpg" || sExt === "jpeg") sMimeType = "image/jpeg";
                            else if (sExt === "pdf") sMimeType = "application/pdf";
                            else if (sExt === "xlsx" || sExt === "xls" || sExt === "csv") sMimeType = "application/vnd.ms-excel";
                            else if (sExt === "docx" || sExt === "doc") sMimeType = "application/msword";
                            else if (sExt === "mp4") sMimeType = "video/mp4"; // <--- Add this line for mp4
                            else if (!sMimeType) sMimeType = "application/octet-stream";

                            // Decode the backend string properly
                            var sBase64 = this._decodeImage(oDoc.Value);

                            return {
                                QprNumber: oDoc.QprNumber,
                                DocumentId: oDoc.DocumentId,
                                fileName: sFileName,
                                mimeType: sMimeType,
                                src: sBase64 ? ("data:" + sMimeType + ";base64," + sBase64) : "",
                                size: sBase64 ? Math.round(sBase64.length * 0.75) : 0
                            };
                        }.bind(this));

                        oVM.setProperty("/attachmentList", aMappedDocs);
                        oVM.setProperty("/attachmentCount", aMappedDocs.length);

                        resolve(); // <--- CRITICAL: Resolves the promise so the busy indicator hides
                    }.bind(this)).catch(function (oError) {
                        console.error("QPRDocumentSet Error:", oError);
                        oVM.setProperty("/attachmentList", []);
                        oVM.setProperty("/attachmentCount", 0);

                        resolve(); // <--- CRITICAL: Resolves the promise even on error
                    });
            }.bind(this));

            // ============================================================
            // HIDE BUSY INDICATOR WHEN BOTH PROMISES FINISH
            // ============================================================
            Promise.all([pHeader, pDocs]).then(function () {
                BusyIndicator.hide();
            });
        },
        // ============================================================
        // ATTACHMENT HANDLERS
        // ============================================================
        formatFileInfo: function (oFile) {
            if (!oFile) {
                return "";
            }
            var iSize = Number(oFile.size) || 0;
            var sSize;
            if (iSize < 1024) {
                sSize = iSize + " B";
            } else if (iSize < 1024 * 1024) {
                sSize = (iSize / 1024).toFixed(1) + " KB";
            } else if (iSize < 1024 * 1024 * 1024) {
                sSize = (iSize / (1024 * 1024)).toFixed(1) + " MB";
            } else {
                sSize = (iSize / (1024 * 1024 * 1024)).toFixed(1) + " GB";
            }
            return (oFile.fileName || "") + " • " + sSize;
        },

        getFileIcon: function (sMimeType) {
            if (!sMimeType) return "sap-icon://document";
            sMimeType = sMimeType.toLowerCase();

            if (sMimeType.indexOf("image/") === 0) return "sap-icon://picture";
            if (sMimeType.indexOf("video/") === 0) return "sap-icon://video";
            if (sMimeType.indexOf("audio/") === 0) return "sap-icon://sound-loud";
            if (sMimeType === "application/pdf") return "sap-icon://pdf-attachment";

            // Check for Excel formats
            if (sMimeType.indexOf("spreadsheet") !== -1 || sMimeType.indexOf("excel") !== -1 || sMimeType.indexOf("csv") !== -1) {
                return "sap-icon://excel-attachment";
            }
            // Check for Word formats
            if (sMimeType.indexOf("word") !== -1 || sMimeType.indexOf("msword") !== -1) {
                return "sap-icon://doc-attachment";
            }
            if (sMimeType.indexOf("zip") !== -1 || sMimeType.indexOf("compressed") !== -1) {
                return "sap-icon://attachment-zip";
            }

            return "sap-icon://document";
        },

        onAttachmentDownload: function (oEvent) {
            var oFile = null;

            // Standard UI5 Event
            if (oEvent && oEvent.getSource) {
                var oContext = oEvent.getSource().getBindingContext("viewModel");
                if (oContext) { oFile = oContext.getObject(); }
            }

            // Direct Object passing from dynamically generated HBox
            if (!oFile && oEvent && oEvent.fileObject) {
                oFile = oEvent.fileObject;
            }

            if (!oFile || !oFile.src) {
                MessageToast.show("File data not available");
                return;
            }

            var oLink = document.createElement("a");
            oLink.href = oFile.src;
            oLink.download = oFile.fileName || "attachment";
            oLink.target = "_blank";
            document.body.appendChild(oLink);
            oLink.click();
            document.body.removeChild(oLink);
        },

        onAttachmentPreview: function (oEvent) {
            var oFile = null;
            if (oEvent && oEvent.getSource) {
                var oContext = oEvent.getSource().getBindingContext("viewModel");
                if (oContext) oFile = oContext.getObject();
            }
            if (!oFile && oEvent && oEvent.fileObject) {
                oFile = oEvent.fileObject;
            }
            if (!oFile || !oFile.src) {
                MessageToast.show("File data not available");
                return;
            }

            var sMimeType = (oFile.mimeType || "").toLowerCase();
            var sExt = (oFile.fileName || "").split('.').pop().toLowerCase();

            // 1. IMAGE PREVIEW (JPG, PNG)
            if (sMimeType.indexOf("image/") === 0) {
                var oImage = new sap.m.Image({ src: oFile.src, width: "100%", densityAware: false });
                var oImageDialog = new sap.m.Dialog({
                    title: oFile.fileName,
                    contentWidth: "600px",
                    contentHeight: "450px",
                    resizable: true,
                    draggable: true,
                    content: [new sap.m.ScrollContainer({ width: "100%", height: "100%", horizontal: true, vertical: true, content: [oImage] })],
                    endButton: new sap.m.Button({ text: "Close", press: function () { oImageDialog.close(); } })
                });
                oImageDialog.attachAfterClose(function () { oImageDialog.destroy(); });
                oImageDialog.open();
                return;
            }

            // 2. PDF PREVIEW
            if (sMimeType === "application/pdf" || sExt === "pdf") {
                try {
                    var sBase64 = oFile.src.split(",")[1];
                    if (!sBase64) { MessageToast.show("PDF data not available"); return; }
                    var sBinary = window.atob(sBase64);
                    var aBytes = new Uint8Array(sBinary.length);
                    for (var i = 0; i < sBinary.length; i++) { aBytes[i] = sBinary.charCodeAt(i); }
                    var oBlob = new Blob([aBytes], { type: "application/pdf" });
                    var sPdfUrl = URL.createObjectURL(oBlob);

                    var oPDFViewer = new PDFViewer({ source: sPdfUrl, title: oFile.fileName || "PDF Preview", showDownloadButton: true });
                    oPDFViewer.attachEventOnce("afterClose", function () { URL.revokeObjectURL(sPdfUrl); oPDFViewer.destroy(); });
                    oPDFViewer.open();
                } catch (oError) {
                    console.error("PDF Preview Error:", oError);
                    MessageBox.error("Unable to preview PDF. The file might be corrupted.");
                }
                return;
            }

            // 3. VIDEO PREVIEW (MP4)
            if (sMimeType.indexOf("video/") === 0 || sExt === "mp4") {
                try {
                    var sVideoHtml = "<div style='width:100%;height:100%;display:flex;justify-content:center;align-items:center;background-color:#000;'>" +
                        "<video width='100%' height='100%' controls autoplay>" +
                        "<source src='" + oFile.src + "' type='" + (sMimeType || "video/mp4") + "'>" +
                        "Your browser does not support HTML5 video." +
                        "</video></div>";

                    var oHtml = new sap.ui.core.HTML({ content: sVideoHtml });

                    var oVideoDialog = new sap.m.Dialog({
                        title: oFile.fileName || "Video Preview",
                        contentWidth: "720px",
                        contentHeight: "480px",
                        resizable: true,
                        draggable: true,
                        content: [oHtml],
                        endButton: new sap.m.Button({
                            text: "Close",
                            press: function () {
                                oVideoDialog.close();
                            }
                        })
                    });
                    oVideoDialog.attachAfterClose(function () { oVideoDialog.destroy(); });
                    oVideoDialog.open();
                } catch (e) {
                    console.error("Video Preview Error:", e);
                    MessageBox.error("Unable to load video preview.");
                }
                return;
            }

            // 4. FALLBACK: OFFICE DOCS (XLSX, DOC) & UNSUPPORTED FILES (Show Download Prompt)
            var sIcon = this.getFileIcon(sMimeType);
            var oInfoDialog = new sap.m.Dialog({
                title: "Attachment Preview", contentWidth: "350px",
                content: [
                    new sap.m.VBox({
                        alignItems: "Center", justifyContent: "Center", class: "sapUiLargeMargin",
                        items: [
                            new sap.ui.core.Icon({ src: sIcon, size: "5rem" }),
                            new sap.m.Text({ text: oFile.fileName, textAlign: "Center", wrapping: true, class: "sapUiMediumMarginTop" }),
                            new sap.m.Text({ text: this.formatFileInfo(oFile), textAlign: "Center", class: "sapUiSmallMarginTop" }),
                            new sap.m.Text({ text: "In-app preview is not available for this file type.", textAlign: "Center", class: "sapUiSmallMarginTop" }),
                            new sap.m.Button({
                                text: "Download File", icon: "sap-icon://download", type: "Emphasized", class: "sapUiMediumMarginTop",
                                press: function () {
                                    var oLink = document.createElement("a");
                                    oLink.href = oFile.src;
                                    oLink.download = oFile.fileName || "attachment";
                                    document.body.appendChild(oLink);
                                    oLink.click();
                                    document.body.removeChild(oLink);
                                }
                            })
                        ]
                    })
                ],
                endButton: new sap.m.Button({ text: "Close", press: function () { oInfoDialog.close(); } })
            });
            oInfoDialog.attachAfterClose(function () { oInfoDialog.destroy(); });
            oInfoDialog.open();
        },
        // ============================================================
        // ATTACHMENT HANDLERS (Replicated from LogisticsHead)
        // ============================================================
        formatFileInfo: function (oFile) {
            if (!oFile) return "";
            var iSize = Number(oFile.size) || 0;
            var sSize;
            if (iSize < 1024) { sSize = iSize + " B"; }
            else if (iSize < 1024 * 1024) { sSize = (iSize / 1024).toFixed(1) + " KB"; }
            else if (iSize < 1024 * 1024 * 1024) { sSize = (iSize / (1024 * 1024)).toFixed(1) + " MB"; }
            else { sSize = (iSize / (1024 * 1024 * 1024)).toFixed(1) + " GB"; }
            return (oFile.fileName || "") + " • " + sSize;
        },

        getFileIcon: function (sMimeType) {
            if (!sMimeType) return "sap-icon://document";
            sMimeType = sMimeType.toLowerCase();
            if (sMimeType.indexOf("image/") === 0) return "sap-icon://picture";
            if (sMimeType.indexOf("video/") === 0) return "sap-icon://video";
            if (sMimeType.indexOf("audio/") === 0) return "sap-icon://sound-loud";
            if (sMimeType === "application/pdf") return "sap-icon://pdf-attachment";
            if (sMimeType.indexOf("spreadsheet") !== -1 || sMimeType.indexOf("excel") !== -1) return "sap-icon://excel-attachment";
            if (sMimeType.indexOf("word") !== -1 || sMimeType.indexOf("msword") !== -1) return "sap-icon://doc-attachment";
            if (sMimeType.indexOf("zip") !== -1 || sMimeType.indexOf("compressed") !== -1) return "sap-icon://attachment-zip";
            return "sap-icon://document";
        },

        onAttachmentDownload: function (oEvent) {
            var oFile = null;
            if (oEvent && oEvent.getSource) {
                var oContext = oEvent.getSource().getBindingContext("viewModel");
                if (oContext) oFile = oContext.getObject();
            }
            if (!oFile && oEvent && oEvent.fileObject) {
                oFile = oEvent.fileObject;
            }
            if (!oFile || !oFile.src) {
                MessageToast.show("File data not available");
                return;
            }
            var oLink = document.createElement("a");
            oLink.href = oFile.src;
            oLink.download = oFile.fileName || "attachment";
            oLink.target = "_blank";
            document.body.appendChild(oLink);
            oLink.click();
            document.body.removeChild(oLink);
        },



        onViewAttachments: function () {
            var oView = this.getView();
            var oModel = oView.getModel("viewModel");
            var aAttachments = oModel.getProperty("/attachmentList") || [];

            if (!aAttachments.length) {
                MessageToast.show("No attachments available.");
                return;
            }

            if (this._oAttachmentsDialog) {
                this._oAttachmentsDialog.destroy();
                this._oAttachmentsDialog = null;
            }

            var oList = new sap.m.List({ mode: "None", showSeparators: "Inner" });

            aAttachments.forEach(function (oFile) {
                var oIcon = new sap.ui.core.Icon({
                    src: this.getFileIcon(oFile.mimeType),
                    size: "2rem"
                }).addStyleClass("sapUiSmallMarginBegin sapUiSmallMarginEnd"); // <-- Added sapUiSmallMarginBegin

                var oFileName = new sap.m.Link({
                    text: oFile.fileName,
                    wrapping: true,
                    press: function () {
                        this.onAttachmentPreview({
                            getSource: function () {
                                return { getBindingContext: function () { return { getObject: function () { return oFile; } }; } };
                            }
                        });
                    }.bind(this)
                });

                var oFileInfo = new sap.m.Text({
                    text: this.formatFileInfo(oFile),
                    wrapping: true
                }).addStyleClass("sapUiTinyMarginTop");

                var oTextBox = new sap.m.VBox({ items: [oFileName, oFileInfo] });

                var oDownloadButton = new sap.m.Button({
                    icon: "sap-icon://download",
                    type: "Transparent",
                    tooltip: "Download",
                    press: function () {
                        this.onAttachmentDownload({
                            getSource: function () {
                                return { getBindingContext: function () { return { getObject: function () { return oFile; } }; } };
                            }
                        });
                    }.bind(this)
                });

                var oPreviewButton = new sap.m.Button({
                    icon: "sap-icon://show",
                    type: "Transparent",
                    tooltip: "Preview",
                    press: function () {
                        this.onAttachmentPreview({ fileObject: oFile });
                    }.bind(this)
                });

                // NOTE: Remove button purposefully omitted here
                var oButtons = new sap.m.HBox({
                    alignItems: "Center",
                    items: [oPreviewButton, oDownloadButton]
                });

                var oLeft = new sap.m.HBox({
                    alignItems: "Center",
                    width: "75%",
                    items: [oIcon, oTextBox]
                });

                var oRow = new sap.m.HBox({
                    width: "100%",
                    alignItems: "Center",
                    justifyContent: "SpaceBetween",
                    items: [oLeft, oButtons]
                });

                var oItem = new sap.m.CustomListItem({ content: [oRow] });
                oList.addItem(oItem);
            }, this);

            this._oAttachmentsDialog = new sap.m.Dialog({
                title: "View Attachments",
                contentWidth: "500px",
                contentHeight: "300px",
                resizable: true,
                draggable: true,
                content: [oList],
                beginButton: new sap.m.Button({
                    text: "Close",
                    type: "Emphasized",
                    press: function () {
                        this._oAttachmentsDialog.close();
                    }.bind(this)
                }),
                afterClose: function () {
                    this._oAttachmentsDialog.destroy();
                    this._oAttachmentsDialog = null;
                }.bind(this)
            });

            oView.addDependent(this._oAttachmentsDialog);
            this._oAttachmentsDialog.open();
        },
        // ============================================================
        // ATTACHMENT HELPERS
        // ============================================================
        _decodeImage: function (sValue) {
            if (!sValue) {
                return "";
            }
            try {
                var sLevel1 = atob(sValue).trim();
                // Check if the decoded string is STILL base64 (Double encoded by SAP)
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
                return "";
            }
        },
        onCaseNumberDetailsPress: function (oEvent) {
            var oButton = oEvent.getSource();
            var oContext =
                oButton.getBindingContext("viewModel");
            if (!oContext) {
                MessageBox.warning(
                    "Unable to get selected line item."
                );
                return;
            }
            var oRow =
                oContext.getObject();
            var oVM =
                this.getView().getModel("viewModel");
            var oModel =
                this.getView().getModel();
            // ==========================================
            // QPR NUMBER
            // ==========================================
            var sQprNumber =
                oRow.QprNumber ||
                oVM.getProperty("/selectedQPR") ||
                "";
            // ==========================================
            // CASE NUMBER
            // ==========================================
            var sCaseNumberDisplay =
                String(
                    oRow.UpdCaseNumber || ""
                ).trim();
            console.log("====================================");
            console.log("PROJECT HEAD CASE DIMENSION DETAILS");
            console.log("QPR:", sQprNumber);
            console.log("UPD CASE NUMBER:", sCaseNumberDisplay);
            console.log("====================================");
            if (!sQprNumber) {
                MessageBox.error(
                    "QPR Number is not available."
                );
                return;
            }
            if (!sCaseNumberDisplay) {
                MessageBox.warning(
                    "No Case Number is assigned to this line item."
                );
                return;
            }

            var aCaseNumbers =
                sCaseNumberDisplay
                    .split(",")
                    .map(function (sValue) {
                        sValue =
                            String(sValue || "").trim();
                        if (!sValue) {
                            return null;
                        }
                        var aMatch =
                            sValue.match(
                                /^(.+?)\s*-\s*([\d.]+)$/
                            );
                        if (!aMatch) {
                            console.warn(
                                "Unable to parse case number:",
                                sValue
                            );
                            return null;
                        }
                        return {
                            CaseNumber:
                                aMatch[1].trim(),
                            Quantity:
                                Number(aMatch[2])
                        };
                    })
                    .filter(Boolean);
            console.log(
                "CASE NUMBERS TO READ:",
                aCaseNumbers
            );
            if (!aCaseNumbers.length) {
                MessageBox.warning(
                    "Unable to identify Case Number details."
                );
                return;
            }
            BusyIndicator.show(0);
            // ==========================================
            // READ CASE DIMENSION FOR EACH CASE NUMBER
            // ==========================================
            var aReadPromises =
                aCaseNumbers.map(function (oCase) {
                    return new Promise(function (
                        resolve,
                        reject
                    ) {
                        console.log(
                            "Reading CaseDimensionSet:",
                            oCase.CaseNumber
                        );
                        readV4(oModel, "/CaseDimensionSet", [
                                    new Filter(
                                        "QprNumber",
                                        FilterOperator.EQ,
                                        sQprNumber
                                    ),
                                    new Filter(
                                        "NewCaseNumber",
                                        FilterOperator.EQ,
                                        oCase.CaseNumber
                                    )
                                ]).then(function (oData) {
                                    var aResults =
                                        oData || [];
                                    console.log(
                                        "CaseDimension result:",
                                        oCase.CaseNumber,
                                        aResults
                                    );
                                    if (
                                        aResults.length === 0
                                    ) {
                                        console.warn(
                                            "No CaseDimension found for:",
                                            oCase.CaseNumber
                                        );
                                        resolve(null);
                                        return;
                                    }
                                    // Make sure returned
                                    // NewCaseNumber matches
                                    // requested CaseNumber.
                                    var oDimension =
                                        aResults.find(
                                            function (oItem) {
                                                return String(
                                                    oItem.NewCaseNumber || ""
                                                ).trim() ===
                                                    oCase.CaseNumber;
                                            }
                                        );
                                    if (!oDimension) {
                                        console.warn(
                                            "Case number mismatch.",
                                            {
                                                Requested:
                                                    oCase.CaseNumber,
                                                Returned:
                                                    aResults.map(
                                                        function (
                                                            oItem
                                                        ) {
                                                            return oItem.NewCaseNumber;
                                                        }
                                                    )
                                            }
                                        );
                                        resolve(null);
                                        return;
                                    }
                                    // ==================================
                                    // FINAL DIALOG OBJECT
                                    // ==================================
                                    resolve({
                                        CaseNumber:
                                            oDimension.NewCaseNumber,
                                        Quantity:
                                            oCase.Quantity,
                                        Length:
                                            oDimension.Length || "",
                                        Breadth:
                                            oDimension.Breadth || "",
                                        Height:
                                            oDimension.Height || "",
                                        VolumetricDimension:
                                            oDimension.DimensBox || "",
                                        GrossWeight:
                                            oDimension.GrossWeight || "",
                                        UOM:
                                            oDimension.UnitOfMeasure || ""
                                    });
                                }).catch(function (oError) {
                                    console.error(
                                        "CaseDimensionSet READ ERROR:",
                                        oCase.CaseNumber,
                                        oError
                                    );
                                    reject(oError);
                                });
                    });
                });
            // ==========================================
            // WAIT FOR ALL CASE NUMBERS
            // ==========================================
            Promise.all(aReadPromises)
                .then(function (aResults) {
                    BusyIndicator.hide();
                    var aMatched =
                        aResults.filter(
                            function (oItem) {
                                return oItem !== null;
                            }
                        );
                    console.log(
                        "FINAL PROJECT HEAD CASE DETAILS:",
                        aMatched
                    );
                    if (!aMatched.length) {
                        MessageBox.warning(
                            "No Case Dimension details found."
                        );
                        return;
                    }
                    this._openCaseDimensionDialog(
                        aMatched
                    );
                }.bind(this))
                .catch(function (oError) {
                    BusyIndicator.hide();
                    console.error(
                        "Failed to load CaseDimensionSet:",
                        oError
                    );
                    MessageBox.error(
                        "Failed to load Case Dimension details."
                    );
                });
        },
        _openCaseDimensionDialog: function (aDimensions) {
            var oDialogModel = new JSONModel({
                items: aDimensions || []
            });
            // Destroy existing dialog if any
            if (this._caseDimensionDialog) {
                this._caseDimensionDialog.destroy();
                this._caseDimensionDialog = null;
            }
            var oTable = new sap.m.Table({
                width: "100%",
                inset: false,
                columns: [
                    new sap.m.Column({
                        header: new sap.m.Text({
                            text: "Case Number"
                        })
                    }),
                    new sap.m.Column({
                        header: new sap.m.Text({
                            text: "Quantity"
                        })
                    }),
                    new sap.m.Column({
                        header: new sap.m.Text({
                            text: "L"
                        })
                    }),
                    new sap.m.Column({
                        header: new sap.m.Text({
                            text: "B"
                        })
                    }),
                    new sap.m.Column({
                        header: new sap.m.Text({
                            text: "H"
                        })
                    }),
                    new sap.m.Column({
                        header: new sap.m.Text({
                            text: "Volumetric Dimension - KG"
                        })
                    }),
                    new sap.m.Column({
                        header: new sap.m.Text({
                            text: "Gross Weight - KG"
                        })
                    }),
                    new sap.m.Column({
                        header: new sap.m.Text({
                            text: "UOM"
                        })
                    })
                ]
            });
            oTable.bindItems({
                path: "/items",
                template: new sap.m.ColumnListItem({
                    cells: [
                        new sap.m.Text({
                            text: "{CaseNumber}"
                        }),
                        new sap.m.Text({
                            text: "{Quantity}"
                        }),
                        new sap.m.Text({
                            text: "{Length}"
                        }),
                        new sap.m.Text({
                            text: "{Breadth}"
                        }),
                        new sap.m.Text({
                            text: "{Height}"
                        }),
                        new sap.m.Text({
                            text: "{VolumetricDimension}"
                        }),
                        new sap.m.Text({
                            text: "{GrossWeight}"
                        }),
                        new sap.m.Text({
                            text: "{UOM}"
                        })
                    ]
                })
            });
            this._caseDimensionDialog = new sap.m.Dialog({
                title: "Case Dimension Details",
                contentWidth: "750px",
                contentHeight: "300px",
                resizable: true,
                draggable: true,
                content: [
                    new sap.m.VBox({
                        class: "sapUiSmallMargin",
                        items: [
                            oTable
                        ]
                    })
                ],
                beginButton: new sap.m.Button({
                    text: "Close",
                    press: function () {
                        this._caseDimensionDialog.close();
                    }.bind(this)
                }),
                afterClose: function () {
                    if (this._caseDimensionDialog) {
                        this._caseDimensionDialog.destroy();
                        this._caseDimensionDialog = null;
                    }
                }.bind(this)
            });
            this._caseDimensionDialog.setModel(oDialogModel);
            this.getView().addDependent(this._caseDimensionDialog);
            this._caseDimensionDialog.open();
        },
        onAckQtyChange: function (oEvent) {
            var oInput = oEvent.getSource();
            var oRow = oInput.getBindingContext("viewModel").getObject();
            var fAckQty = parseFloat(oInput.getValue()) || 0;
            var fDispatchQty = parseFloat(oRow.DispatchQty) || 0;
            if (fAckQty > fDispatchQty) {
                oInput.setValueState("Error");
                oInput.setValueStateText("Acknowledged Quantity cannot be greater than Dispatch Quantity");
            } else {
                oInput.setValueState("None");
            }
            oRow.AcknldgQty = oInput.getValue();
        },

        onSubmit: function () {
            var oTable = this.byId("lineItemTable");
            var aSelectedItems = oTable.getSelectedItems();
            var oVM = this.getView().getModel("viewModel");
            var oModel = this.getView().getModel();
            var that = this;

            // ============================================================
            // VALIDATION: SELECTED ROWS
            // ============================================================
            if (!aSelectedItems || aSelectedItems.length === 0) {
                MessageToast.show("Please select at least one row");
                return;
            }

            var sRemarks = oVM.getProperty("/remarks") || "";
            var sCreatedBy = oVM.getProperty("/createdBy") || "";

            if (!sRemarks || sRemarks.trim() === "") {
                MessageBox.error("Please enter remarks");
                return;
            }

            // ============================================================
            // VALIDATION: ACKNOWLEDGED QUANTITY
            // ============================================================
            for (var i = 0; i < aSelectedItems.length; i++) {
                var oSelectedRow = aSelectedItems[i]
                    .getBindingContext("viewModel")
                    .getObject();

                var fAckQty = parseFloat(oSelectedRow.AcknldgQty);
                var fDispatchQty = parseFloat(oSelectedRow.DispatchQty);

                fAckQty = isNaN(fAckQty) ? 0 : fAckQty;
                fDispatchQty = isNaN(fDispatchQty) ? 0 : fDispatchQty;

                if (fAckQty > fDispatchQty) {
                    MessageBox.error(
                        "Acknowledged Quantity should be less than or equal to Dispatch Quantity for Item No: " +
                        (oSelectedRow.ItemNo || "")
                    );
                    return;
                }
            }

            // ============================================================
            // HEADER VALUES FROM ASSEMBLER VIEW
            // ============================================================
            var sAssemblerId =
                oVM.getProperty("/selectedAssemblerId") || "";

            var sQPR =
                oVM.getProperty("/selectedQPR") || "";

            var sInvoice =
                oVM.getProperty("/selectedInvoice") || "";

            var sSalesOrder =
                oVM.getProperty("/selectedSO") || "";

            var fTotalFrtCostRe =
                parseFloat(oVM.getProperty("/TotalFrtCostRe")) || 0;

            var fTotalMatCostRe =
                parseFloat(oVM.getProperty("/TotalMatCostRe")) || 0;

            var fTotalCostRe =
                parseFloat(oVM.getProperty("/TotalCostRe")) || 0;

            var fTotalFrtCostAs =
                parseFloat(oVM.getProperty("/TotalFrtCostAs")) || 0;

            var fTotalMatCostAs =
                parseFloat(oVM.getProperty("/TotalMatCostAs")) || 0;

            var fTotalCostAs =
                parseFloat(oVM.getProperty("/TotalCostAs")) || 0;

            // ============================================================
            // BUILD PAYLOAD
            // Copy all fields fetched by Go Press and add the same
            // explicit fields used in the reference Submit.
            // ============================================================
            var aPayload = aSelectedItems.map(function (oItem) {
                var oRow = oItem
                    .getBindingContext("viewModel")
                    .getObject();

                // Preserve every property returned for this line item.
                var oPayload = Object.assign({}, oRow);

                // Remove OData metadata
                delete oPayload.__metadata;
                Object.keys(oPayload).forEach(function (sKey) {
                    if (sKey.indexOf("@odata.") === 0 || sKey.indexOf("@odata.") > 0) {
                        delete oPayload[sKey];
                    }
                });

                // Remove fields not defined in QPRApprvHeaderItemSet
                [
                    "TotalCostRe",
                    "TotalCostAs",
                    "Breadth",
                    "Height",
                    "Length",
                    "GrossWeight",
                    "DimensBox",
                    "UnitOfMeasure"
                ].forEach(function (sField) {
                    delete oPayload[sField];
                });
                // ========================================================
                // MERGE INFORMATION
                // ========================================================
                oPayload.__entity = "QPRApprvHeaderItemSet";
                oPayload.__operation = "MERGE";
                oPayload.__key = {
                    fieldName: "QprNumber",
                    value: oRow.QprNumber || sQPR
                };

                // ========================================================
                // BASIC INFORMATION
                // ========================================================
                oPayload.QprNumber =
                    oRow.QprNumber || sQPR;

                oPayload.Uom =
                    oRow.Uom || oRow.UnitOfMeasure || "";

                oPayload.UnitOfMeasure =
                    oRow.UnitOfMeasure || oRow.Uom || "";

                oPayload.Commodity =
                    oRow.Commodity || "";
                LogisticsCostingRemarks: oRow.LogisticsCostingRemarks || "";

                oPayload.WeightEa =
                    oRow.WeightEa !== null &&
                        oRow.WeightEa !== undefined &&
                        oRow.WeightEa !== ""
                        ? String(oRow.WeightEa)
                        : "0";

                // ========================================================
                // INVOICE / SALES ORDER
                // Include fields used in the reference Submit and the
                // fields displayed in the Assembler view.
                // ========================================================
                oPayload.InvoiceNew =
                    String(oRow.InvoiceNew || sInvoice || "").trim();

                oPayload.SalesClaimNew =
                    String(oRow.SalesClaimNew || sSalesOrder || "").trim();

                oPayload.InvoiceNo =
                    String(oRow.InvoiceNo || sInvoice || "").trim();

                oPayload.SalesClaim =
                    String(oRow.SalesClaim || sSalesOrder || "").trim();

                // ========================================================
                // COST INFORMATION - RE
                // ========================================================
                // COST INFORMATION - RE
                oPayload.TotalMatCostRe =
                    String(fTotalMatCostRe.toFixed(3));

                oPayload.TotalFrtCostRe =
                    String(fTotalFrtCostRe.toFixed(3));
                // ========================================================
                // COST INFORMATION - ASSEMBLER
                // ========================================================
                // COST INFORMATION - ASSEMBLER
                oPayload.TotalMatCostAs =
                    String(fTotalMatCostAs.toFixed(3));

                oPayload.TotalFrtCostAs =
                    String(fTotalFrtCostAs.toFixed(3));
                // ========================================================
                // OWNERSHIP
                // ========================================================
                oPayload.Ownership =
                    oRow.Ownership || "";

                oPayload.OwnershipName =
                    oRow.OwnershipName || "";

                // ========================================================
                // WEIGHT
                // ========================================================
                oPayload.TotalWeight =
                    oRow.TotalWeight !== null &&
                        oRow.TotalWeight !== undefined &&
                        oRow.TotalWeight !== ""
                        ? String(oRow.TotalWeight)
                        : "0";

                // ========================================================
                // USER / MAIL
                // ========================================================
                oPayload.CreatedBy =
                    oRow.CreatedBy || sCreatedBy || "";

                oPayload.Mail =
                    oRow.Mail || that.loginEmail || "";

                // ========================================================
                // UNIT COST
                // ========================================================
                oPayload.UnitCostSd =
                    oRow.UnitCostSd !== null &&
                        oRow.UnitCostSd !== undefined &&
                        oRow.UnitCostSd !== ""
                        ? String(oRow.UnitCostSd)
                        : "0";

                oPayload.UnitCost =
                    oRow.UnitCost !== null &&
                        oRow.UnitCost !== undefined &&
                        oRow.UnitCost !== ""
                        ? String(oRow.UnitCost)
                        : "0";

                // ========================================================
                // CURRENCY
                // ========================================================
                oPayload.CurrencySd =
                    oRow.CurrencySd || "";

                oPayload.Currency =
                    oRow.Currency || "";

                // ========================================================
                // TRANSPORT
                // ========================================================
                oPayload.ModeOfTrnsprt =
                    oVM.getProperty("/ModeOfTrnsprt") ||
                    oRow.ModeOfTrnsprt ||
                    "";

                // ========================================================
                // CASE / REWORK
                // ========================================================
                oPayload.UpdCaseNumber =
                    oRow.UpdCaseNumber || "";

                oPayload.ReplRework =
                    oRow.ReplRework || "";

                // ========================================================
                // COUNTRY
                // ========================================================
                oPayload.Country =
                    oRow.Country || "";

                oPayload.CountryCode =
                    oRow.CountryCode || "";

                // ========================================================
                // QUALITY
                // ========================================================

                oPayload.DefectType =
                    oRow.DefectType || "";

                oPayload.NatureDefect =
                    oRow.NatureDefect || "";

                oPayload.PartCond =
                    oRow.PartCond || "";

                oPayload.PackagingCond =
                    oRow.PackagingCond || "";

                // ========================================================
                // ITEM / PLANT
                // ========================================================
                oPayload.ItemNo =
                    oRow.ItemNo || "";

                oPayload.Plant =
                    oRow.Plant || "";

                oPayload.DispatchPlant =
                    oRow.DispatchPlant || "";

                // ========================================================
                // ASSEMBLER
                // ========================================================
                oPayload.AssemblerId =
                    oRow.AssemblerId || sAssemblerId;

                oPayload.AssemblerName =
                    oRow.AssemblerName || "";

                // ========================================================
                // PROJECT COMMENTS / REMARKS
                // ========================================================
                oPayload.Remarks = sRemarks;
                oPayload.QprAcceptRem = oRow.QprAcceptRem || "";
                oPayload.QualityRemarks = oRow.QualityRemarks || "";
                oPayload.CkdQualityRem = oRow.CkdQualityRem || "";
                oPayload.ProjectComments = oRow.ProjectComments || "";
                oPayload.FinanceRem = oRow.FinanceRem || "";
                oPayload.SparesRem = oRow.SparesRem || "";
                oPayload.ProjectPartsRem = oRow.ProjectPartsRem || "";
                oPayload.LogisticsCostingRemarks = oRow.LogisticsCostingRemarks || "";
                oPayload.QualityHeadRemarks = oRow.QualityHeadRemarks || "";
                oPayload.DcdShipmentRem = oRow.DcdShipmentRem || "";
                oPayload.AcknowledgedRem = sRemarks;


                // ========================================================
                // MODEL INFORMATION - FIELDS SHOWN IN THE VIEW
                // ========================================================
                oPayload.ModelFamily =
                    oRow.ModelFamily || "";

                oPayload.ModelGroup =
                    oRow.ModelGroup || "";

                oPayload.ModelCode =
                    oRow.ModelCode || "";

                oPayload.ModelDesc =
                    oRow.ModelDesc || "";

                // ========================================================
                // APPROVAL
                // ========================================================
                oPayload.ApprovalFlag = true;

                oPayload.PartialApproval =
                    oRow.PartialApproval === true ||
                    oRow.PartialApproval === "true";

                oPayload.OverallStat = "PROCESSED";
                // oRow.OverallStat || "";

                oPayload.CurrentStep =
                    oRow.CurrentStep || "";

                oPayload.Approval1 = oRow.Approval1 || "";
                oPayload.DateApproved1 = that.formatSAPDate(oRow.DateApproved1, "DateApproved1");

                oPayload.Approval2 = oRow.Approval2 || "";
                oPayload.DateApproved2 = that.formatSAPDate(oRow.DateApproved2, "DateApproved2");

                oPayload.Approval3 = oRow.Approval3 || "";
                oPayload.DateApproved3 = that.formatSAPDate(oRow.DateApproved3, "DateApproved3");

                oPayload.Approval4 = oRow.Approval4 || "";
                oPayload.DateApproved4 = that.formatSAPDate(oRow.DateApproved4, "DateApproved4");

                oPayload.FinUpdBy = oRow.FinUpdBy || "";
                oPayload.FinUpdDate = that.formatSAPDate(oRow.FinUpdDate, "FinUpdDate");

                oPayload.SparesUpdBy = oRow.SparesUpdBy || "";
                oPayload.SparesUpdDt = that.formatSAPDate(oRow.SparesUpdDt, "SparesUpdDt");

                oPayload.ProjectPartsUpdBy = oRow.ProjectPartsUpdBy || "";
                oPayload.ProjectPartsUpdDt = that.formatSAPDate(oRow.ProjectPartsUpdDt, "ProjectPartsUpdDt");

                oPayload.LogCostUpdBy = oRow.LogCostUpdBy || "";
                oPayload.LogCostUpdDt = that.formatSAPDate(oRow.LogCostUpdDt, "LogCostUpdDt");

                oPayload.Approval5 = oRow.Approval5 || "";
                oPayload.DateApproved5 = that.formatSAPDate(oRow.DateApproved5, "DateApproved5");

                oPayload.DcdShipmentUpdBy = oRow.DcdShipmentUpdBy || "";
                oPayload.DcdShipUpdDt = that.formatSAPDate(oRow.DcdShipUpdDt, "DcdShipUpdDt");

                oPayload.AcknowledgedBy = that.loginEmail || "",
                    oPayload.AcknowledgedDt = that.formatSAPDate(new Date(), "AcknowledgedDt");

                // ========================================================
                // QUANTITIES - INCLUDING EDITABLE ACKNOWLEDGED QUANTITY
                // ========================================================
                var aNumericFields = [
                    "ClaimQty",
                    "ApprvdQty",
                    "DispatchQty",
                    "AcknldgQty"
                ];

                aNumericFields.forEach(function (sField) {
                    var vValue = oRow[sField];

                    oPayload[sField] =
                        vValue !== null &&
                            vValue !== undefined &&
                            vValue !== ""
                            ? String(vValue)
                            : "0";
                });

                // ========================================================
                // AWB / CASE / HU
                // ========================================================
                oPayload.AwbNumber =
                    oRow.AwbNumber || "";

                oPayload.CaseNumber =
                    oRow.CaseNumber || "";

                oPayload.HuNumber =
                    oRow.HuNumber || "";

                // ========================================================
                // DATE FIELDS
                // ========================================================
                [
                    "DispatchDate",
                    "ContRecptDate",
                    "UnpackDate",
                    "ReqRaiseDate"
                ].forEach(function (sField) {
                    oPayload[sField] =
                        that.formatSAPDate(oRow[sField], sField);
                });
                // ========================================================
                // OTHER FIELDS FROM THE REFERENCE PAYLOAD
                // ========================================================
                [
                    "Department",
                    "HuNumber",
                    "NatureDefect",
                    "Ownership",
                    "OwnershipName",
                    "PackagingCond",
                    "PartCond",
                    "ReplRework",
                    "DispatchPlant",
                    "AwbNumber",
                    "ModelFamily",
                    "ModelGroup",
                    "ModelCode",
                    "ModelDesc",
                    "UpdCaseNumber",
                    "Country",
                    "CountryCode",
                    "Currency",
                    "CurrencySd",
                    "CurrentStep",
                    "DefectType",
                    "Plant",
                    "QualityRemarks",
                    "QualityHeadRemarks",
                    "Commodity",
                    "AssemblerName"
                ].forEach(function (sField) {
                    if (
                        oPayload[sField] === null ||
                        oPayload[sField] === undefined
                    ) {
                        oPayload[sField] = "";
                    }
                });

                // Final cleanup: remove fields not supported by the entity
                [
                    "TotalCostRe",
                    "TotalCostAs",
                    "Breadth",
                    "Height",
                    "Length",
                    "GrossWeight",
                    "DimensBox",
                    "UnitOfMeasure"
                ].forEach(function (sField) {
                    delete oPayload[sField];
                });

                return oPayload;
            });

            // ============================================================
            // LOG PAYLOAD
            // ============================================================
            console.log("====================================");
            console.log("ASSEMBLER SUBMIT PAYLOAD");
            console.log("Selected rows:", aSelectedItems.length);
            console.log(JSON.stringify(aPayload, null, 2));
            console.log("====================================");

            // ============================================================
            // ODATA MERGE
            // ============================================================
            BusyIndicator.show(0);

            var oOperation = oModel.bindContext("/updateQPRData(...)");
            oOperation.setParameter("payload", JSON.stringify(aPayload));
            oOperation.execute("$direct").then(function () {
                    var oData = oOperation.getBoundContext().getObject() || {};
                    BusyIndicator.hide();

                    console.log("Merge Success:", oData);

                    var oResult =
                        oData.updateQPRData || oData;

                    if (oResult.success) {
                        MessageBox.success(
                            "Receipt confirmation submitted successfully",
                            {
                                title: "Success",

                                onClose: function () {
                                    oVM.setProperty("/remarks", "");
                                    oTable.removeSelections(true);

                                    that.resetScreen();
                                    window.location.reload();
                                }
                            });
                    } else {
                        MessageBox.error(
                            "Submission failed: " +
                            (
                                oResult.message ||
                                oData.message ||
                                "Unknown error"
                            )
                        );
                    }
                }).catch(function (oError) {
                    BusyIndicator.hide();

                    console.error("Merge Error:", oError);

                    var sMessage = oError.message || "Unknown error";

                    if (oError.responseText) {
                        try {
                            var oErrorResponse =
                                JSON.parse(oError.responseText);

                            sMessage =
                                (
                                    oErrorResponse.error &&
                                    oErrorResponse.error.message &&
                                    (
                                        oErrorResponse.error.message.value ||
                                        oErrorResponse.error.message
                                    )
                                ) || sMessage;
                        } catch (e) {
                            sMessage = oError.responseText;
                        }
                    }

                    MessageBox.error(
                        "Submission failed: " + sMessage
                    );
                }).finally(function () {
                    oOperation.destroy();
                });
        },
        onLineItemsUpdateFinished: function (oEvent) {
            var oTable = oEvent.getSource();

            if (oTable.getItems().length > 0) {
                this._bRestoringSelection = true;

                oTable.selectAll();

                this._bRestoringSelection = false;
            }
        },
        onSelectionChange: function (oEvent) {
            if (this._bRestoringSelection) {
                return;
            }

            var oTable = oEvent.getSource();
            var aItems = oTable.getItems();

            if (!aItems.length) {
                return;
            }

            // Check whether every row is selected
            var bAllSelected = aItems.every(function (oItem) {
                return oItem.getSelected();
            });

            // If even one row is unchecked, select all rows again
            if (!bAllSelected) {
                this._bRestoringSelection = true;

                oTable.selectAll();

                this._bRestoringSelection = false;
            }
        },
        resetScreen: function () {
            var oModel = this.getView().getModel("viewModel");
            oModel.setProperty("/selectedQPR", "");
            oModel.setProperty("/selectedSO", "");
            oModel.setProperty("/lineItems", []);
            oModel.setProperty("/attachmentList", []);
            oModel.setProperty("/attachmentCount", 0);
            var oTable = this.byId("lineItemTable");
            oTable.removeSelections(true);
            oModel.setProperty("/remarks", "");
        },
    });
});