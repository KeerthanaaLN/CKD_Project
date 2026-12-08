sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageToast",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/ui/model/json/JSONModel"
], function (
    Controller,
    MessageToast,
    Filter,
    FilterOperator,
    JSONModel
) {
    "use strict";

    return Controller.extend("ns.approver.controller.approver_main", {

        // =============================================
        // INITIALIZATION
        // =============================================

        onInit: function () {

            var oRoleModel = new JSONModel({
                "QPR Acceptance CKD Assembler Quality": false,
                "Manufacturing Quality": false,
                "CKD Quality": false,
                "Project Team - Parts Details": false
            });

            this.getView().setModel(
                oRoleModel,
                "roleVisibility"
            );

            this._approverMapping = {

                RouteApprover1: {
                    stage: "02",
                    role: "QPR Acceptance CKD Assembler Quality"
                },

                RouteApprover2: {
                    stage: "03",
                    role: "Manufacturing Quality"
                },

                RouteApprover3: {
                    stage: "04",
                    role: "CKD Quality"
                },

                RouteApprover4: {
                    stage: "05",
                    role: "Project Team - Parts Details"
                }

            };

            this._loadUserRoles();
        },

        // =============================================
        // LOAD USER ROLES - ODATA V4
        // =============================================

        _loadUserRoles: async function () {

            var oComponent = this.getOwnerComponent();

            var oModel = oComponent.getModel();

            var oRoleModel = this.getView()
                .getModel("roleVisibility");

            var oListBinding;

            this.getView().setBusy(true);

            // Reset existing role permissions

            Object.keys(oRoleModel.getData())
                .forEach(function (sRole) {

                    oRoleModel.setProperty(
                        "/" + sRole,
                        false
                    );

                });

            oComponent.getModel("roleData").setData({
                roles: [],
                loaded: false
            });

            try {

                // Get email from Component.js

                var sMail =
                    await oComponent.getLoggedInEmail();

                console.log("Logged In Mail:", sMail);

                // OData V4 binding with email filter

                oListBinding = oModel.bindList(
                    "/RoleAssignment",
                    undefined,
                    undefined,
                    [
                        new Filter(
                            "MailAddress",
                            FilterOperator.EQ,
                            sMail
                        )
                    ],
                    {
                        $$groupId: "$direct"
                    }
                );

                // Fetch matching role records

                var aUserRoles = [];
                var iStart = 0;
                var iPageSize = 100;

                while (true) {

                    var aContexts =
                        await oListBinding.requestContexts(
                            iStart,
                            iPageSize
                        );

                    aContexts.forEach(function (oContext) {

                        aUserRoles.push(
                            oContext.getObject()
                        );

                    });

                    iStart += aContexts.length;

                    if (
                        !aContexts.length ||
                        (
                            oListBinding.isLengthFinal() &&
                            iStart >= oListBinding.getLength()
                        )
                    ) {
                        break;
                    }
                }

                console.log("User Roles:", aUserRoles);
                console.table(aUserRoles);

                // Enable respective approver tiles

                aUserRoles.forEach(function (oItem) {

                    switch (oItem.NewRole) {

                        case "QPR Acceptance CKD Assembler Quality":

                            oRoleModel.setProperty(
                                "/QPR Acceptance CKD Assembler Quality",
                                true
                            );

                            break;

                        case "Manufacturing Quality":

                            oRoleModel.setProperty(
                                "/Manufacturing Quality",
                                true
                            );

                            break;

                        case "CKD Quality":

                            oRoleModel.setProperty(
                                "/CKD Quality",
                                true
                            );

                            break;

                        case "Project Team - Parts Details":

                            oRoleModel.setProperty(
                                "/Project Team - Parts Details",
                                true
                            );

                            break;
                    }
                });

                // Store assigned roles in Component model

                var aRoleNames = [
                    ...new Set(
                        aUserRoles.map(function (oItem) {
                            return oItem.NewRole;
                        }).filter(Boolean)
                    )
                ];

                oComponent.getModel("roleData").setData({
                    roles: aRoleNames,
                    loaded: true
                });

                console.log(
                    "Role Visibility:",
                    oRoleModel.getData()
                );

                if (!aUserRoles.length) {

                    MessageToast.show(
                        "No roles assigned to this user."
                    );
                }

            } catch (oError) {

                console.error(
                    "Role Loading Error:",
                    oError
                );

                MessageToast.show(
                    "Failed to load roles."
                );

            } finally {

                if (oListBinding) {
                    oListBinding.destroy();
                }

                this.getView().setBusy(false);
            }
        },

        // =============================================
        // APPROVER TILE PRESS
        // =============================================

        onTilePress: function (oEvent) {

            var oTile = oEvent.getSource();

            var sRouteTarget =
                oTile.data("routeTarget");

            var oMapping =
                this._approverMapping[sRouteTarget];

            if (!oMapping) {

                MessageToast.show(
                    "Invalid approver configuration."
                );

                return;
            }

            var oRoleModel = this.getView()
                .getModel("roleVisibility");

            if (
                oTile.getState() === "Disabled" ||
                !oRoleModel.getProperty(
                    "/" + oMapping.role
                )
            ) {

                MessageToast.show(
                    "You are not authorized."
                );

                return;
            }

            var oComponent =
                this.getOwnerComponent();

            // Store selected workflow stage

            oComponent.getModel("workflow").setData({

                stage: oMapping.stage,

                role: oMapping.role,

                routeTarget: sRouteTarget

            });

            console.log(
                "Selected Workflow:",
                oComponent.getModel("workflow").getData()
            );

            // Navigate to individual approver screen

            var oRouter = oComponent.getRouter();

            if (!oRouter.getRoute(sRouteTarget)) {

                MessageToast.show(
                    "Approver screen is not configured yet."
                );

                return;
            }

            oRouter.navTo(sRouteTarget);
        },

        // =============================================
        // REFRESH
        // =============================================

        onRefresh: function () {

            this._loadUserRoles();

        }

    });
});