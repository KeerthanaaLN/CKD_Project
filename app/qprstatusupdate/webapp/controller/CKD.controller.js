sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/core/mvc/XMLView",
    "sap/m/MessageToast"
], function (Controller, XMLView, MessageToast) {
    "use strict";

    return Controller.extend("ns.qprstatusupdate.controller.CKD", {

        onInit: function () {
            this._pages = {};
            this._startCarousel();

            console.log("Component Model:",
                this.getOwnerComponent().getModel()
            );
        },

        _showPage: async function (sPage) {

            if (!this._isAuthorized(sPage)) {
                MessageToast.show("You are not authorized to access this page");
                return;
            }

            var oApp = this.byId("appContainer");

            var oPageMap = {
                finance: "ns.qprstatusupdate.view.Finance",
                spares: "ns.qprstatusupdate.view.Spares",
                project: "ns.qprstatusupdate.view.Project",
                logistics: "ns.qprstatusupdate.view.Logistics",
                projectHead: "ns.qprstatusupdate.view.ProjectHead",
                logisticsHead: "ns.qprstatusupdate.view.LogisticsHead"
            };

            var sViewName = oPageMap[sPage];

            if (!sViewName) {
                return;
            }

            try {

                if (!this._pages[sPage]) {

                    this._pages[sPage] = this.getOwnerComponent().runAsOwner(
                        function () {
                            return XMLView.create({
                                id: this.createId(sPage),
                                viewName: sViewName
                            });
                        }.bind(this)
                    ).then(function (oView) {

                        oView.setModel(
                            this.getOwnerComponent().getModel()
                        );

                        oView.setModel(
                            this.getOwnerComponent().getModel("i18n"),
                            "i18n"
                        );

                        oView.setModel(
                            this.getOwnerComponent().getModel("roleData"),
                            "roleData"
                        );

                        oView.addStyleClass("sapUiNoContentPadding");

                        oApp.addPage(oView);

                        return oView;

                    }.bind(this)).catch(function (oError) {
                        delete this._pages[sPage];
                        throw oError;
                    }.bind(this));
                }

                var oPage = await this._pages[sPage];

                this.byId("landingSection").setVisible(false);
                oApp.setVisible(true);

                oApp.to(oPage.getId());

            } catch (oError) {
                console.error("Page loading failed:", oError);
                MessageToast.show("Unable to load page");
            }
        },

        _isAuthorized: function (sPage) {

            var oRoleModel = this.getOwnerComponent()
                .getModel("roleData");

            var aRoles = oRoleModel
                ? oRoleModel.getProperty("/roles") || []
                : [];

            var oPageRoleMap = {
                newrequest: "QPR Acceptance CKD Assembler Quality",
                finance: "Finance INR Pricing",
                spares: "Spares Country Pricing",
                project: "Project Team - Shipment Packing",
                logistics: "DCD Transport Cost",
                projectHead: "QPR Approval manufacturing Quality Head",
                logisticsHead: "DCD Shipment Invoicing",
                assembler: "Assembler"
            };

            var sRequired = oPageRoleMap[sPage];

            return !!sRequired && aRoles.includes(sRequired);
        },

        onItemSelect: function (oEvent) {
            var sKey = oEvent.getParameter("item").getKey();
            return this._showPage(sKey);
        },

        onNavFinance: function () {
            return this._showPage("finance");
        },

        onNavSpares: function () {
            return this._showPage("spares");
        },

        onNavProject: function () {
            return this._showPage("project");
        },

        onNavLogistics: function () {
            return this._showPage("logistics");
        },

        onNavProjectHead: function () {
            return this._showPage("projectHead");
        },

        onNavLogisticsHead: function () {
            return this._showPage("logisticsHead");
        },

        onLogoPress: function () {

            this.byId("landingSection").setVisible(true);
            this.byId("appContainer").setVisible(false);

        },

        _startCarousel: function () {

            var oCarousel = this.byId("mainCarousel");

            if (this._carouselInterval) {
                clearInterval(this._carouselInterval);
            }

            this._carouselInterval = setInterval(function () {

                if (
                    oCarousel &&
                    oCarousel.getDomRef() &&
                    oCarousel.getPages().length > 0
                ) {
                    oCarousel.next();
                }

            }, 3000);
        },

        onToggleSideNav: function () {

            var oSideNav = this.byId("sideNavigation");

            oSideNav.setExpanded(
                !oSideNav.getExpanded()
            );
        },

        showDashboardObjectPage: async function (sQprNumber) {

            var oApp = this.byId("appContainer");

            try {

                if (!this._pages.dashboardObject) {

                    this._pages.dashboardObject =
                        this.getOwnerComponent().runAsOwner(
                            function () {
                                return XMLView.create({
                                    id: this.createId("dashboardObject"),
                                    viewName:
                                        "ns.mainviewckdcopy.view.DashboardObjectPage"
                                });
                            }.bind(this)
                        ).then(function (oView) {

                            oView.setModel(
                                this.getOwnerComponent().getModel()
                            );

                            oApp.addPage(oView);

                            return oView;

                        }.bind(this)).catch(function (oError) {
                            delete this._pages.dashboardObject;
                            throw oError;
                        }.bind(this));
                }

                var oView = await this._pages.dashboardObject;

                await oView.getController().loadData(sQprNumber);

                this.byId("landingSection").setVisible(false);
                oApp.setVisible(true);

                oApp.to(oView.getId());

            } catch (oError) {
                console.error(oError);
                MessageToast.show("Unable to load dashboard");
            }
        },

        onExit: function () {

            if (this._carouselInterval) {
                clearInterval(this._carouselInterval);
                this._carouselInterval = null;
            }
        }

    });
});