sap.ui.define([
    "sap/ui/core/UIComponent",
    "ns/qprstatusupdate/model/models",
    "sap/ui/model/json/JSONModel",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator"
], function (UIComponent, models, JSONModel, Filter, FilterOperator) {
    "use strict";



    var DUMMY_MAIL_ID = "abinaya.kumanan@laderatechnology.com";

    // Maps exact NewRole values from RoleAssignment to roleData flags
    var ROLE_TO_FLAG_MAP = {
        "QPR Acceptance CKD Assembler Quality": "canAccessNewRequest",
        "Finance INR Pricing": "canAccessFinance",
        "Spares Country Pricing": "canAccessSpares",
        "Project Team - Shipment Packing": "canAccessProject",
        "DCD Transport Cost": "canAccessLogistics",
        "QPR Approval manufacturing Quality Head": "canAccessProjectHead",
        "DCD Shipment Invoicing": "canAccessLogisticsHead",
        "Assembler": "canAccessAssembler"
    };

    return UIComponent.extend("ns.qprstatusupdate.Component", {
        metadata: {
            manifest: "json",
            interfaces: [
                "sap.ui.core.IAsyncContentCreation"
            ]
        },
        getLoggedInEmail: async function () {
            return (this.getModel("user")?.getProperty("/emailUsed") || DUMMY_MAIL_ID).trim();
        },

        init: function () {
            UIComponent.prototype.init.apply(this, arguments);
            this.setModel(models.createDeviceModel(), "device");

            var sEmailToUse = DUMMY_MAIL_ID.trim();

            this.setModel(new JSONModel({
                dummyEmail: sEmailToUse,
                emailUsed: sEmailToUse
            }), "user");

            this.setModel(new JSONModel({
                roles: [],
                exists: false,
                loaded: false,
                canAccessNewRequest: false,
                canAccessFinance: false,
                canAccessSpares: false,
                canAccessProject: false,
                canAccessLogistics: false,
                canAccessProjectHead: false,
                canAccessLogisticsHead: false,
                canAccessAssembler: false
            }), "roleData");

            this.getRouter().initialize();

            this._loadRoleAndInvoiceData(sEmailToUse);
        },

        _buildRoleFlags: function (aRoles) {
            var oFlags = {
                canAccessNewRequest: false,
                canAccessFinance: false,
                canAccessSpares: false,
                canAccessProject: false,
                canAccessLogistics: false,
                canAccessProjectHead: false,
                canAccessLogisticsHead: false,
                canAccessAssembler: false
            };

            aRoles.forEach(function (sRole) {
                var sFlagName = ROLE_TO_FLAG_MAP[sRole];
                if (sFlagName) {
                    oFlags[sFlagName] = true;
                }
            });

            return oFlags;
        },

        _loadRoleAndInvoiceData: async function (sEmailToUse) {
            var oModel = this.getModel();
            var oRoleModel = this.getModel("roleData");
            var sNormalizedEmail = (sEmailToUse || DUMMY_MAIL_ID).trim().toLowerCase();

            try {
                if (!sNormalizedEmail || !oModel) {
                    oRoleModel.setData(Object.assign({
                        roles: [],
                        exists: false,
                        loaded: true
                    }, this._buildRoleFlags([])));
                    return;
                }

                var oRoleBinding = oModel.bindList("/RoleAssignment", undefined, undefined, [], {
                    $$groupId: "$direct"
                });
                var aRoleContexts = await oRoleBinding.requestContexts(0, 500);
                var aAllResults = aRoleContexts.map(function (oCtx) {
                    return oCtx.getObject();
                });
                oRoleBinding.destroy();

                var aMatchedRows = aAllResults.filter(function (oRow) {
                    return oRow.MailAddress &&
                        oRow.MailAddress.trim().toLowerCase() === sNormalizedEmail;
                });

                var bExists = aMatchedRows.length > 0;
                var aRoles = Array.from(new Set(
                    aMatchedRows.map(function (oRow) {
                        return oRow.NewRole ? oRow.NewRole.trim() : "";
                    }).filter(function (sRole) {
                        return !!sRole;
                    })
                ));

                oRoleModel.setData(Object.assign({
                    roles: aRoles,
                    exists: bExists,
                    loaded: true
                }, this._buildRoleFlags(aRoles)));

                console.log("Dummy mail used:", sNormalizedEmail);
                console.log("Matched RoleAssignment rows:", aMatchedRows);
                console.log("Assigned roles:", aRoles);

                if (bExists) {
                    try {
                        var oInvBinding = oModel.bindList(
                            "/SalesInvoiceSet",
                            undefined,
                            undefined,
                            [new Filter("Mail", FilterOperator.EQ, sEmailToUse)],
                            { $$groupId: "$direct" }
                        );
                        var aInvContexts = await oInvBinding.requestContexts(0, 500);
                        var aInvoices = aInvContexts.map(function (oCtx) {
                            return oCtx.getObject();
                        });
                        oInvBinding.destroy();

                        var oInvoiceModel = new JSONModel({ invoices: aInvoices });
                        this.setModel(oInvoiceModel, "invoiceModel");
                        sap.ui.getCore().setModel(oInvoiceModel, "invoiceModel");
                    } catch (oInvError) {
                        console.error("Error reading SalesInvoiceSet:", oInvError);
                    }
                }
            } catch (oError) {
                console.error("Error reading RoleAssignment:", oError);
                oRoleModel.setData(Object.assign({
                    roles: [],
                    exists: false,
                    loaded: true
                }, this._buildRoleFlags([])));
            }
        },

        hasRole: function (sRole) {
            var aRoles = this.getModel("roleData").getProperty("/roles") || [];
            return aRoles.indexOf(sRole) > -1;
        }
    });
});