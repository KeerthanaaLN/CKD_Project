sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/core/mvc/XMLView",
    "sap/m/MessageBox",
    "sap/ui/model/json/JSONModel",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator"
], function (
    Controller,
    XMLView,
    MessageBox,
    JSONModel,
    Filter,
    FilterOperator
) {
    "use strict";

    return Controller.extend("ns.ckdms.controller.CKDMainScreen", {

        // =============================================
        // INITIALIZATION
        // =============================================

        onInit: function () {

            this._pages = {};
            this._bPageLoading = false;

            // Role Model

            var oRoleModel = new JSONModel({

                loginEmail: "",
                roles: [],
                assignments: [],
                isAssembler: false,
                loaded: false,
                loading: true,
                error: false,
                errorMessage: ""

            });

            this.getView().setModel(
                oRoleModel,
                "roleData"
            );

            // Start Carousel

            this._startCarousel();

            // Fetch Logged-in User Roles

            this._loadUserRoles();
        },

       
// =============================================
// FETCH LOGGED-IN USER ROLES
// =============================================

_loadUserRoles: async function () {

    var oComponent = this.getOwnerComponent();

    var oODataModel = oComponent.getModel();

    var oRoleModel =
        this.getView().getModel("roleData");

    var oListBinding;

    oRoleModel.setData({

        loginEmail: "",
        roles: [],
        assignments: [],
        isAssembler: false,
        loaded: false,
        loading: true,
        error: false,
        errorMessage: ""

    });

    try {

        // Get email from Component.js

        var sEmail =
            await oComponent.getLoggedInEmail();

        oRoleModel.setProperty(
            "/loginEmail",
            sEmail
        );

        console.log("Logged-in Email:", sEmail);

        // Filter RoleAssignment by email

        var aFilters = [

            new Filter(
                "MailAddress",
                FilterOperator.EQ,
                sEmail
            )

        ];

        // OData V4 binding

        oListBinding = oODataModel.bindList(
            "/RoleAssignment",
            undefined,
            undefined,
            aFilters,
            {
                $$groupId: "$direct"
            }
        );

        // Retrieve matching records

        var aRoleAssignments = [];

        var iStart = 0;
        var iPageSize = 100;

        while (true) {

            var aContexts =
                await oListBinding.requestContexts(
                    iStart,
                    iPageSize
                );

            aContexts.forEach(function (oContext) {

                aRoleAssignments.push(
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

        // Extract unique roles

        var aRoles = Array.from(
            new Set(
                aRoleAssignments.map(function (oItem) {

                    return String(
                        oItem.NewRole || ""
                    ).trim();

                }).filter(Boolean)
            )
        );

        // Check Assembler role

        var bIsAssembler = aRoles.some(
            function (sRole) {

                return sRole.toLowerCase() ===
                    "assembler";
            }
        );

        // Update role model

        oRoleModel.setData({

            loginEmail: sEmail,
            roles: aRoles,
            assignments: aRoleAssignments,
            isAssembler: bIsAssembler,
            loaded: true,
            loading: false,
            error: false,
            errorMessage: ""

        });

        console.log(
            "Role Assignment Records:",
            aRoleAssignments
        );

        console.log("Assigned Roles:", aRoles);

        console.log("Is Assembler:", bIsAssembler);

    } catch (oError) {

        console.error(
            "Role Assignment fetching failed:",
            oError
        );

        oRoleModel.setProperty("/error", true);

        oRoleModel.setProperty(
            "/errorMessage",
            oError.message ||
            "Unable to retrieve assigned roles."
        );

        oRoleModel.setProperty(
            "/isAssembler",
            false
        );

    } finally {

        if (oListBinding) {
            oListBinding.destroy();
        }

        oRoleModel.setProperty(
            "/loading",
            false
        );
    }

},


        // =============================================
        // CHECK PAGE AUTHORIZATION
        // =============================================

        _isAuthorized: function (sPage) {

            var oRoleModel =
                this.getView().getModel("roleData");

            if (
                !oRoleModel ||
                !oRoleModel.getProperty("/loaded")
            ) {

                return false;
            }

            var mPageRoles = {

                newrequest: "Assembler",

                assembler: "Assembler"

            };

            var sRequiredRole = mPageRoles[sPage];

            if (!sRequiredRole) {

                return false;
            }

            var aRoles =
                oRoleModel.getProperty("/roles") || [];

            return aRoles.some(function (sRole) {

                return sRole.toLowerCase() ===
                    sRequiredRole.toLowerCase();

            });
        },

        // =============================================
        // PAGE NAVIGATION
        // =============================================

        _showPage: async function (sPage) {

            if (this._bPageLoading) {
                return;
            }

            var oRoleModel =
                this.getView().getModel("roleData");

            // Check Role Loading

            if (oRoleModel.getProperty("/loading")) {

                MessageBox.information(
                    "Please wait while your roles are loading."
                );

                return;
            }

            // Check Authorization

            if (!this._isAuthorized(sPage)) {

                MessageBox.warning(
                    "You are not authorized to access this application."
                );

                return;
            }

            var oComponent = this.getOwnerComponent();

            var oApp = this.byId("appContainer");

            var mViews = {

                newrequest: "ns.ckdms.view.Main",

                assembler: "ns.ckdms.view.Assembler"

            };

            var sViewName = mViews[sPage];

            if (!sViewName) {
                return;
            }

            this._bPageLoading = true;

            this.getView().setBusy(true);

            try {

                // Create View Only Once

                if (!this._pages[sPage]) {

                    var sViewId = this.createId(sPage);

                    // Create View Under Owner Component

                    var oView = await oComponent.runAsOwner(

                        function () {

                            return XMLView.create({

                                viewName: sViewName,

                                id: sViewId

                            });
                        }
                    );

                    // Default OData V4 Model

                    oView.setModel(
                        oComponent.getModel()
                    );

                    // i18n Model

                    var oI18nModel =
                        oComponent.getModel("i18n");

                    if (oI18nModel) {

                        oView.setModel(
                            oI18nModel,
                            "i18n"
                        );
                    }

                    // Logged-in User Model

                    var oUserModel =
                        oComponent.getModel("user");

                    if (oUserModel) {

                        oView.setModel(
                            oUserModel,
                            "user"
                        );
                    }

                    // Role Model

                    oView.setModel(
                        oRoleModel,
                        "roleData"
                    );

                    oView.addStyleClass(
                        "sapUiNoContentPadding"
                    );

                    // Add View to Application Container

                    oApp.addPage(oView);

                    // Cache View

                    this._pages[sPage] = oView;
                }

                // Hide Landing Screen

                this.byId("landingSection")
                    .setVisible(false);

                // Show Application Container

                oApp.setVisible(true);

                // Navigate to Selected Page

                oApp.to(this._pages[sPage]);

            } catch (oError) {

                console.error(
                    "Page loading failed:",
                    oError
                );

                MessageBox.error(

                    oError.message ||
                    "Unable to open the application."

                );

            } finally {

                this._bPageLoading = false;

                this.getView().setBusy(false);
            }
        },

        // =============================================
        // ASSEMBLER QPR RAISE
        // =============================================

        onNavNewRequest: function () {

            this._showPage("newrequest");
        },

        // =============================================
        // ASSEMBLER RECEIPT ACKNOWLEDGEMENT
        // =============================================

        onNavAssembler: function () {

            this._showPage("assembler");
        },

        // =============================================
        // SIDE NAVIGATION
        // =============================================

        onItemSelect: function (oEvent) {

            var oItem = oEvent.getParameter("item");

            if (oItem) {

                this._showPage(oItem.getKey());
            }
        },

        // =============================================
        // HOME PAGE
        // =============================================

        onLogoPress: function () {

            if (this._bPageLoading) {
                return;
            }

            var oApp = this.byId("appContainer");

            oApp.destroyPages();

            this._pages = {};

            this.byId("landingSection")
                .setVisible(true);

            oApp.setVisible(false);
        },

        // =============================================
        // CAROUSEL
        // =============================================

        _startCarousel: function () {

            var oCarousel = this.byId("mainCarousel");

            if (this._carouselInterval) {

                clearInterval(this._carouselInterval);
            }

            this._carouselInterval = setInterval(

                function () {

                    if (
                        oCarousel &&
                        oCarousel.getDomRef() &&
                        oCarousel.getPages().length > 0
                    ) {

                        oCarousel.next();
                    }

                }, 3000
            );
        },

        // =============================================
        // TOGGLE SIDE NAVIGATION
        // =============================================

        onToggleSideNav: function () {

            var oSideNav =
                this.byId("sideNavigation");

            oSideNav.setExpanded(
                !oSideNav.getExpanded()
            );
        },

        // =============================================
        // CLEANUP
        // =============================================

        onExit: function () {

            if (this._carouselInterval) {

                clearInterval(this._carouselInterval);

                this._carouselInterval = null;
            }
        }

    });
});