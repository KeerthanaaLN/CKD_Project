
sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/m/MessageToast",
    "sap/m/MessageBox"
], function (
    Controller,
    JSONModel,
    Filter,
    FilterOperator,
    MessageToast,
    MessageBox
) {
    "use strict";

    var ENTITY = "/RoleAssignment";
    var UPDATE_GROUP = "roleChanges";

    function createNewRow(sUser) {
        return {
            MailAddress: "",
            OldRole: "",
            NewRole: "",
            CreatedBy: sUser || "",
            originalMail: "",
            originalNewRole: "",
            isInEditMode: true,
            isDisplayMode: false,
            isNew: true,
            emailEditable: true
        };
    }

    function getKey(sMail, sRole) {
        return (sMail || "").trim().toLowerCase() +
            "||" + (sRole || "").trim().toLowerCase();
    }

    return Controller.extend(
        "ns.roleassignment.controller.roleScreen",
        {

            // ==========================================
            // INITIALIZATION
            // ==========================================

            onInit: function () {

                this._sLoggedInUser = "";
                this._mContexts = {};

                var oApproverModel = new JSONModel({
                    Approvers: [
                        { ID: 1, name: "QPR Acceptance CKD Assembler Quality" },
                        { ID: 2, name: "Manufacturing Quality" },
                        { ID: 3, name: "CKD Quality" },
                        { ID: 4, name: "Project Team - Parts Details" },
                        { ID: 5, name: "Finance INR Pricing" },
                        { ID: 6, name: "Spares Country Pricing" },
                        { ID: 7, name: "Project Team - Shipment Packing" },
                        { ID: 8, name: "DCD Transport Cost" },
                        { ID: 9, name: "QPR Approval manufacturing Quality Head" },
                        { ID: 10, name: "DCD Shipment Invoicing" },
                        { ID: 11, name: "Assembler" }
                    ]
                });

                this.getView().setModel(
                    oApproverModel,
                    "approverModel"
                );

                var oLocalModel = new JSONModel({
                    assignments: [],
                    allAssignments: [],
                    searchQuery: "",
                    saveEnabled: false,
                    updateEnabled: false,
                    deleteEnabled: false
                });

                this.getView().setModel(
                    oLocalModel,
                    "local"
                );

                this._getLoggedInUser();

                this._loadUsers();
            },

            // ==========================================
            // ODATA V4 MODEL
            // ==========================================

            _getODataModel: function () {
                return this.getOwnerComponent().getModel();
            },

            // Get logged-in user
            _getLoggedInUser: function () {

                if (
                    sap.ushell &&
                    sap.ushell.Container
                ) {
                    sap.ushell.Container
                        .getServiceAsync("UserInfo")
                        .then(function (oUserInfo) {

                            var oUser = oUserInfo.getUser();

                            this._sLoggedInUser =
                                oUser.getEmail() ||
                                oUser.getFullName() ||
                                "";

                            this.getView()
                                .getModel("local")
                                .refresh(true);

                        }.bind(this))
                        .catch(function (oError) {
                            console.warn(
                                "Unable to retrieve logged-in user",
                                oError
                            );
                        });
                }
            },

            // ==========================================
            // READ - LOAD ROLE ASSIGNMENTS
            // ==========================================

            _loadUsers: async function () {

                var oModel = this._getODataModel();
                var oLocalModel =
                    this.getView().getModel("local");

                if (!oModel) {
                    MessageBox.error("OData V4 model not found");
                    return;
                }

                this.getView().setBusy(true);

                try {

                    var oListBinding = oModel.bindList(
                        ENTITY,
                        undefined,
                        undefined,
                        undefined,
                        {
                            $select: "MailAddress,OldRole,NewRole,CreatedBy"
                        }
                    );

                    var aContexts =
                        await oListBinding.requestContexts(0, 1000);

                    this._mContexts = {};

                    var aUsers = aContexts.map(function (oContext) {

                        var oData = oContext.getObject();

                        var sKey = getKey(
                            oData.MailAddress,
                            oData.NewRole
                        );

                        this._mContexts[sKey] = oContext;

                        return {
                            MailAddress: oData.MailAddress || "",
                            originalMail: oData.MailAddress || "",

                            OldRole: oData.OldRole || "",
                            NewRole: oData.NewRole || "",

                            originalNewRole: oData.NewRole || "",

                            CreatedBy: oData.CreatedBy || "",

                            isInEditMode: false,
                            isDisplayMode: true,
                            isNew: false,
                            emailEditable: false
                        };

                    }.bind(this));

                    var sSearch =
                        oLocalModel.getProperty("/searchQuery") || "";

                    oLocalModel.setData({
                        assignments: aUsers.slice(),
                        allAssignments: aUsers.slice(),
                        searchQuery: sSearch,
                        saveEnabled: false,
                        updateEnabled: false,
                        deleteEnabled: false
                    });

                    this._setButtons(false, false, false);

                    this._applySearch(sSearch);

                } catch (oError) {

                    console.error("OData V4 READ error:", oError);

                    MessageBox.error(
                        oError.message ||
                        "Failed to load role assignments"
                    );

                } finally {

                    this.getView().setBusy(false);

                }
            },

            // ==========================================
            // SEARCH
            // ==========================================

            onSearch: function (oEvent) {

                var sQuery = (
                    oEvent.getParameter("newValue") || ""
                ).trim();

                this.getView()
                    .getModel("local")
                    .setProperty("/searchQuery", sQuery);

                this._applySearch(sQuery);
            },

            _applySearch: function (sQuery) {

                var oTable = this.byId("userTable");

                var oBinding = oTable.getBinding("items");

                var aFilters = [];

                if (sQuery) {

                    aFilters.push(new Filter({
                        filters: [
                            new Filter(
                                "MailAddress",
                                FilterOperator.Contains,
                                sQuery
                            ),
                            new Filter(
                                "NewRole",
                                FilterOperator.Contains,
                                sQuery
                            )
                        ],
                        and: false
                    }));

                }

                oBinding.filter(aFilters);
            },

            // ==========================================
            // SELECTION CHANGE
            // ==========================================

            onSelectionChange: function () {

                var aSelected =
                    this.byId("userTable").getSelectedItems();

                var oModel =
                    this.getView().getModel("local");

                var aData =
                    oModel.getProperty("/assignments") || [];

                var bNewRowExists = aData.some(function (r) {
                    return r.isNew;
                });

                var bEditInProgress = aData.some(function (r) {
                    return r.isInEditMode;
                });

                oModel.setProperty(
                    "/updateEnabled",
                    !bNewRowExists &&
                    !bEditInProgress &&
                    aSelected.length > 0
                );

                oModel.setProperty(
                    "/deleteEnabled",
                    !bEditInProgress &&
                    aSelected.length > 0
                );

                oModel.setProperty(
                    "/saveEnabled",
                    bEditInProgress
                );
            },

            // ==========================================
            // CREATE
            // ==========================================

            onCreate: function () {

                var oModel =
                    this.getView().getModel("local");

                var aUsers =
                    oModel.getProperty("/assignments").slice();

                aUsers.unshift(
                    createNewRow(this._sLoggedInUser)
                );

                oModel.setProperty("/assignments", aUsers);

                this._setButtons(true, false, false);

                MessageToast.show(
                    "New row added. Enter details and save."
                );
            },

            // ==========================================
            // UPDATE
            // ==========================================

            onUpdate: function () {

                var oTable = this.byId("userTable");

                var aSelected = oTable.getSelectedItems();

                if (!aSelected.length) {
                    MessageToast.show("Select rows to update");
                    return;
                }

                var oModel =
                    this.getView().getModel("local");

                var aUsers =
                    oModel.getProperty("/assignments");

                aSelected.forEach(function (oItem) {

                    var oContext =
                        oItem.getBindingContext("local");

                    var iIndex = parseInt(
                        oContext.getPath().split("/").pop(),
                        10
                    );

                    aUsers[iIndex].isInEditMode = true;
                    aUsers[iIndex].isDisplayMode = false;
                    aUsers[iIndex].emailEditable = false;

                });

                oModel.setProperty(
                    "/assignments",
                    aUsers.slice()
                );

                this._setButtons(true, true, false);

                MessageToast.show(
                    "Change the role and click Save"
                );
            },

            // ==========================================
            // ROLE CHANGE
            // ==========================================

            onRoleChange: function (oEvent) {

                var oSelect = oEvent.getSource();

                var oContext =
                    oSelect.getBindingContext("local");

                var sPath = oContext.getPath();

                var oModel =
                    this.getView().getModel("local");

                oModel.setProperty(
                    sPath + "/NewRole",
                    oSelect.getSelectedKey()
                );

                oModel.setProperty("/saveEnabled", true);

                oModel.setProperty("/deleteEnabled", false);
            },

            // ==========================================
            // SAVE CONFIRMATION
            // ==========================================

            onSave: function () {

                MessageBox.confirm(
                    "Do you want to save the changes?",
                    {
                        actions: [
                            MessageBox.Action.YES,
                            MessageBox.Action.NO
                        ],
                        emphasizedAction: MessageBox.Action.YES,

                        onClose: function (sAction) {

                            if (
                                sAction === MessageBox.Action.YES
                            ) {
                                this._doSave();
                            }

                        }.bind(this)
                    }
                );
            },

            // ==========================================
            // SAVE - ODATA V4
            // ==========================================

            _doSave: async function () {

                var oModel = this._getODataModel();

                var oLocalModel =
                    this.getView().getModel("local");

                var aUsers =
                    oLocalModel.getProperty("/assignments");

                // Validate edited rows
                for (var i = 0; i < aUsers.length; i++) {

                    var oUser = aUsers[i];

                    if (!oUser.isInEditMode) {
                        continue;
                    }

                    if (
                        !oUser.MailAddress ||
                        !oUser.MailAddress.trim()
                    ) {
                        MessageBox.error(
                            "Email Address cannot be empty"
                        );
                        return;
                    }

                    if (!this._isValidEmail(oUser.MailAddress.trim())) {
                        MessageBox.error(
                            "Enter a valid email address: " +
                            oUser.MailAddress
                        );
                        return;
                    }

                    if (!oUser.NewRole) {
                        MessageBox.error(
                            "Please select a role for " +
                            oUser.MailAddress
                        );
                        return;
                    }
                }

                // Duplicate validation
                for (var j = 0; j < aUsers.length; j++) {

                    var oCheck = aUsers[j];

                    if (!oCheck.isInEditMode) {
                        continue;
                    }

                    var sCheckKey = getKey(
                        oCheck.MailAddress,
                        oCheck.NewRole
                    );

                    for (var k = 0; k < aUsers.length; k++) {

                        if (j === k) {
                            continue;
                        }

                        if (
                            getKey(
                                aUsers[k].MailAddress,
                                aUsers[k].NewRole
                            ) === sCheckKey
                        ) {

                            MessageBox.error(
                                "Duplicate entry: " +
                                oCheck.MailAddress +
                                " already has the role " +
                                oCheck.NewRole
                            );

                            return;
                        }
                    }
                }

                var aNewUsers = aUsers.filter(function (u) {
                    return u.isNew;
                });

                var aUpdatedUsers = aUsers.filter(function (u) {

                    return (
                        u.isInEditMode &&
                        !u.isNew &&
                        u.NewRole !== u.originalNewRole
                    );

                });

                if (
                    !aNewUsers.length &&
                    !aUpdatedUsers.length
                ) {
                    MessageToast.show("No changes to save");
                    return;
                }

                this.getView().setBusy(true);

                try {

                    // Create binding with an application update group
                    var oListBinding = oModel.bindList(
                        ENTITY,
                        undefined,
                        undefined,
                        undefined,
                        {
                            $$updateGroupId: UPDATE_GROUP
                        }
                    );

                    // ----------------------------------
                    // CREATE NEW RECORDS
                    // ----------------------------------

                    aNewUsers.forEach(function (oUser) {

                        oListBinding.create({

                            MailAddress:
                                oUser.MailAddress.trim(),

                            OldRole: "",

                            NewRole: oUser.NewRole,

                            CreatedBy:
                                this._sLoggedInUser || ""

                        });

                    }.bind(this));

                    // ----------------------------------
                    // UPDATE EXISTING RECORDS
                    // Composite key cannot be modified.
                    // Create new key + delete old key.
                    // ----------------------------------

                    aUpdatedUsers.forEach(function (oUser) {

                        var sOldKey = getKey(
                            oUser.originalMail,
                            oUser.originalNewRole
                        );

                        var oOldContext =
                            this._mContexts[sOldKey];

                        if (!oOldContext) {
                            throw new Error(
                                "Original record not found: " +
                                oUser.originalMail
                            );
                        }

                        // Create replacement record
                        oListBinding.create({

                            MailAddress: oUser.originalMail,

                            OldRole: oUser.originalNewRole,

                            NewRole: oUser.NewRole,

                            CreatedBy:
                                this._sLoggedInUser || ""

                        });

                        // Delete previous record
                        oOldContext.delete(UPDATE_GROUP);

                    }.bind(this));

                    // Submit all create/delete operations
                    await oModel.submitBatch(UPDATE_GROUP);

                    MessageToast.show("Saved successfully");

                    this.byId("userTable").removeSelections(true);

                    await this._loadUsers();

                } catch (oError) {

                    console.error("OData V4 SAVE error:", oError);

                    MessageBox.error(
                        oError.message ||
                        "Failed to save role assignments"
                    );

                } finally {

                    this.getView().setBusy(false);

                }
            },

            // ==========================================
            // DELETE CONFIRMATION
            // ==========================================

            onDelete: function () {

                var aSelected =
                    this.byId("userTable").getSelectedItems();

                if (!aSelected.length) {
                    MessageToast.show("Select rows to delete");
                    return;
                }

                MessageBox.confirm(
                    "Are you sure you want to delete selected rows?",
                    {
                        actions: [
                            MessageBox.Action.YES,
                            MessageBox.Action.NO
                        ],

                        emphasizedAction: MessageBox.Action.YES,

                        onClose: function (sAction) {

                            if (
                                sAction === MessageBox.Action.YES
                            ) {
                                this._doDelete(aSelected);
                            }

                        }.bind(this)
                    }
                );
            },

            // ==========================================
            // DELETE - ODATA V4
            // ==========================================

            _doDelete: async function (aSelectedItems) {

                var oModel = this._getODataModel();

                var oLocalModel =
                    this.getView().getModel("local");

                var aNewIndices = [];
                var aPersistedContexts = [];

                aSelectedItems.forEach(function (oItem) {

                    var oContext =
                        oItem.getBindingContext("local");

                    var oData = oContext.getObject();

                    var iIndex = parseInt(
                        oContext.getPath().split("/").pop(),
                        10
                    );

                    if (oData.isNew) {

                        aNewIndices.push(iIndex);

                    } else {

                        var sKey = getKey(
                            oData.MailAddress,
                            oData.NewRole
                        );

                        var oBackendContext =
                            this._mContexts[sKey];

                        if (oBackendContext) {
                            aPersistedContexts.push(oBackendContext);
                        }

                    }

                }.bind(this));

                // Remove unsaved rows locally
                if (aNewIndices.length) {

                    var aUsers =
                        oLocalModel.getProperty("/assignments");

                    aNewIndices.sort(function (a, b) {
                        return b - a;
                    });

                    aNewIndices.forEach(function (iIndex) {
                        aUsers.splice(iIndex, 1);
                    });

                    oLocalModel.setProperty(
                        "/assignments",
                        aUsers.slice()
                    );
                }

                if (!aPersistedContexts.length) {

                    this.byId("userTable").removeSelections(true);

                    this._setButtons(false, false, false);

                    MessageToast.show("Deleted successfully");

                    return;
                }

                this.getView().setBusy(true);

                try {

                    // Queue delete operations
                    aPersistedContexts.forEach(function (oContext) {
                        oContext.delete(UPDATE_GROUP);
                    });

                    // Submit OData V4 batch
                    await oModel.submitBatch(UPDATE_GROUP);

                    MessageToast.show("Deleted successfully");

                    this.byId("userTable").removeSelections(true);

                    await this._loadUsers();

                } catch (oError) {

                    console.error("OData V4 DELETE error:", oError);

                    MessageBox.error(
                        oError.message ||
                        "Failed to delete role assignments"
                    );

                } finally {

                    this.getView().setBusy(false);

                }
            },

            // ==========================================
            // CANCEL ROW
            // ==========================================

            onRowCancel: function (oEvent) {

                var oContext =
                    oEvent.getSource().getBindingContext("local");

                var oRow = oContext.getObject();

                var oModel =
                    this.getView().getModel("local");

                var aUsers =
                    oModel.getProperty("/assignments");

                var iIndex = parseInt(
                    oContext.getPath().split("/").pop(),
                    10
                );

                if (oRow.isNew) {

                    aUsers.splice(iIndex, 1);

                    oModel.setProperty(
                        "/assignments",
                        aUsers.slice()
                    );

                } else {

                    oModel.setProperty(
                        oContext.getPath() + "/NewRole",
                        oRow.originalNewRole
                    );

                    oModel.setProperty(
                        oContext.getPath() + "/MailAddress",
                        oRow.originalMail
                    );

                    oModel.setProperty(
                        oContext.getPath() + "/isInEditMode",
                        false
                    );

                    oModel.setProperty(
                        oContext.getPath() + "/isDisplayMode",
                        true
                    );

                    oModel.setProperty(
                        oContext.getPath() + "/emailEditable",
                        false
                    );
                }

                this.byId("userTable").removeSelections(true);

                this._setButtons(false, false, false);
            },

            // ==========================================
            // BUTTON STATE
            // ==========================================

            _setButtons: function (
                bSave,
                bUpdate,
                bDelete
            ) {

                var oModel =
                    this.getView().getModel("local");

                oModel.setProperty("/saveEnabled", bSave);
                oModel.setProperty("/updateEnabled", bUpdate);
                oModel.setProperty("/deleteEnabled", bDelete);
            },

            // ==========================================
            // EMAIL VALIDATION
            // ==========================================

            _isValidEmail: function (sEmail) {

                return /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/
                    .test(sEmail);
            },

            // ==========================================
            // LOGO PRESS
            // ==========================================

            onLogoPress: function () {
                window.open(
                    "https://www.royalenfield.com/",
                    "_blank"
                );
            },

            // ==========================================
            // EXCEL DOWNLOAD
            // ==========================================

            onDownloadExcel: async function () {

                try {

                    await this._loadExcelJSLibrary();

                    var aApprovers = this.getView()
                        .getModel("approverModel")
                        .getProperty("/Approvers");

                    var wb = new window.ExcelJS.Workbook();

                    var ws = wb.addWorksheet("Template");

                    ws.columns = [
                        {
                            header: "Mail Address",
                            key: "MailAddress",
                            width: 40
                        },
                        {
                            header: "Role",
                            key: "NewRole",
                            width: 45
                        }
                    ];

                    ws.getRow(1).font = { bold: true };

                    var wsRoles = wb.addWorksheet("Roles");

                    wsRoles.getColumn(1).width = 45;

                    wsRoles.addRow(["Role"]);

                    aApprovers.forEach(function (oRole) {
                        wsRoles.addRow([oRole.name]);
                    });

                    var sRange =
                        "Roles!$A$2:$A$" +
                        (aApprovers.length + 1);

                    for (var i = 2; i <= 1000; i++) {

                        ws.getCell("B" + i).dataValidation = {
                            type: "list",
                            allowBlank: true,
                            formulae: [sRange],
                            showErrorMessage: true,
                            error: "Select a valid role"
                        };
                    }

                    var buffer = await wb.xlsx.writeBuffer();

                    var blob = new Blob([buffer], {
                        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    });

                    var url = URL.createObjectURL(blob);

                    var a = document.createElement("a");

                    a.href = url;
                    a.download = "RoleAssignment_Template.xlsx";

                    a.click();

                    URL.revokeObjectURL(url);

                } catch (oError) {

                    MessageBox.error(
                        "Excel download failed: " + oError.message
                    );
                }
            },

            // ==========================================
            // EXCEL UPLOAD
            // ==========================================

            onUploadPress: function () {

                if (!this._oFileInput) {

                    this._oFileInput =
                        document.createElement("input");

                    this._oFileInput.type = "file";
                    this._oFileInput.accept = ".xlsx,.xls,.csv";
                    this._oFileInput.style.display = "none";

                    document.body.appendChild(this._oFileInput);

                    this._oFileInput.addEventListener(
                        "change",
                        function (oEvent) {

                            var oFile =
                                oEvent.target.files[0];

                            if (oFile) {
                                this._handleExcelFile(oFile);
                            }

                            oEvent.target.value = "";

                        }.bind(this)
                    );
                }

                this._oFileInput.click();
            },

            _handleExcelFile: async function (oFile) {

                var sExt = oFile.name
                    .split(".")
                    .pop()
                    .toLowerCase();

                if (!["xlsx", "xls", "csv"].includes(sExt)) {
                    MessageBox.error("Upload a valid Excel or CSV file");
                    return;
                }

                try {

                    await this._loadXLSXLibrary();

                    var oReader = new FileReader();

                    oReader.onload = function (oEvent) {

                        try {

                            var aData = [];

                            var aApprovers = this.getView()
                                .getModel("approverModel")
                                .getProperty("/Approvers");

                            if (sExt === "csv") {

                                var aLines = oEvent.target.result
                                    .split(/\r?\n/)
                                    .filter(function (sLine) {
                                        return sLine.trim();
                                    });

                                aData = aLines.slice(1).map(function (sLine) {

                                    var aValues = sLine.split(",");

                                    return {
                                        MailAddress: (aValues[0] || "").trim(),
                                        NewRole: (aValues[1] || "").trim()
                                    };
                                });

                            } else {

                                var XLSX = window.XLSX;

                                var wb = XLSX.read(
                                    new Uint8Array(oEvent.target.result),
                                    { type: "array" }
                                );

                                var sSheetName =
                                    wb.SheetNames.indexOf("Template") !== -1
                                        ? "Template"
                                        : wb.SheetNames[0];

                                var aRows = XLSX.utils.sheet_to_json(
                                    wb.Sheets[sSheetName],
                                    { defval: "" }
                                );

                                aData = aRows.map(function (oRow) {

                                    return {
                                        MailAddress: String(
                                            oRow["Mail Address"] || ""
                                        ).trim(),

                                        NewRole: String(
                                            oRow["Role"] || ""
                                        ).trim()
                                    };
                                });
                            }

                            aData = aData.filter(function (oRow) {
                                return oRow.MailAddress || oRow.NewRole;
                            });

                            if (!aData.length) {
                                MessageBox.error("No valid rows found");
                                return;
                            }

                            // Validate email and role
                            for (var i = 0; i < aData.length; i++) {

                                var oRow = aData[i];

                                if (!this._isValidEmail(oRow.MailAddress)) {
                                    MessageBox.error(
                                        "Invalid email: " + oRow.MailAddress
                                    );
                                    return;
                                }

                                var oMatch = aApprovers.find(function (oRole) {
                                    return oRole.name.toLowerCase() ===
                                        oRow.NewRole.toLowerCase();
                                });

                                if (!oMatch) {
                                    MessageBox.error(
                                        "Invalid role: " + oRow.NewRole
                                    );
                                    return;
                                }

                                oRow.NewRole = oMatch.name;
                            }

                            var oLocalModel =
                                this.getView().getModel("local");

                            var aExisting =
                                oLocalModel.getProperty("/assignments") || [];

                            var oSeen = {};

                            aExisting.forEach(function (oExisting) {

                                oSeen[getKey(
                                    oExisting.MailAddress,
                                    oExisting.NewRole
                                )] = true;

                            });

                            var iDuplicates = 0;

                            var aNewRows = [];

                            aData.forEach(function (oRow) {

                                var sKey = getKey(
                                    oRow.MailAddress,
                                    oRow.NewRole
                                );

                                if (oSeen[sKey]) {
                                    iDuplicates++;
                                    return;
                                }

                                oSeen[sKey] = true;

                                aNewRows.push({

                                    MailAddress: oRow.MailAddress,

                                    OldRole: "",

                                    NewRole: oRow.NewRole,

                                    CreatedBy: this._sLoggedInUser || "",

                                    originalMail: "",
                                    originalNewRole: "",

                                    isInEditMode: true,
                                    isDisplayMode: false,
                                    isNew: true,
                                    emailEditable: true

                                });

                            }.bind(this));

                            if (!aNewRows.length) {
                                MessageToast.show(
                                    "No new records to import"
                                );
                                return;
                            }

                            oLocalModel.setProperty(
                                "/assignments",
                                aNewRows.concat(aExisting)
                            );

                            this._setButtons(true, false, false);

                            MessageToast.show(
                                aNewRows.length +
                                " rows imported. Click Save to upload." +
                                (iDuplicates
                                    ? " " + iDuplicates + " duplicates skipped."
                                    : "")
                            );

                        } catch (oError) {

                            MessageBox.error(
                                "Error reading Excel: " + oError.message
                            );
                        }

                    }.bind(this);

                    if (sExt === "csv") {
                        oReader.readAsText(oFile);
                    } else {
                        oReader.readAsArrayBuffer(oFile);
                    }

                } catch (oError) {

                    MessageBox.error(
                        "Unable to load Excel library: " + oError.message
                    );
                }
            },

            // ==========================================
            // XLSX LIBRARY
            // ==========================================

            _loadXLSXLibrary: function () {

                return new Promise(function (resolve, reject) {

                    if (window.XLSX) {
                        resolve();
                        return;
                    }

                    var script = document.createElement("script");

                    script.src =
                        "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";

                    script.onload = resolve;
                    script.onerror = reject;

                    document.head.appendChild(script);
                });
            },

            // ==========================================
            // EXCELJS LIBRARY
            // ==========================================

            _loadExcelJSLibrary: function () {

                return new Promise(function (resolve, reject) {

                    if (window.ExcelJS) {
                        resolve();
                        return;
                    }

                    var script = document.createElement("script");

                    script.src =
                        "https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js";

                    script.onload = resolve;
                    script.onerror = reject;

                    document.head.appendChild(script);
                });
            },


        }
    );
});
