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

            console.log("CKD View Model:", this.getView().getModel());
            console.log("Component Model:", this.getOwnerComponent().getModel());
        },

        _showPage: async function (sPage) {
            if (!this._isAuthorized(sPage)) {
                MessageToast.show("You are not authorized to access this page");
                return;
            }

            var oApp = this.byId("appContainer");

            var oViewMap = {
                finance: "ns.qprstatusupdate.view.Finance",
                spares: "ns.qprstatusupdate.view.Spares",
                project: "ns.qprstatusupdate.view.Project",
                logistics: "ns.qprstatusupdate.view.Logistics",
                projectHead: "ns.qprstatusupdate.view.ProjectHead",
                logisticsHead: "ns.qprstatusupdate.view.LogisticsHead"
            };

            var sViewName = oViewMap[sPage];
            if (!sViewName) {
                return;
            }

            try {
                if (!this._pages[sPage]) {
                    var oView = await this.getOwnerComponent().runAsOwner(function () {
                        return XMLView.create({
                            viewName: sViewName,
                            id: this.createId(sPage)
                        });
                    }.bind(this));

                    oView.setModel(this.getOwnerComponent().getModel());
                    oView.setModel(this.getOwnerComponent().getModel("i18n"), "i18n");
                    oView.setModel(this.getOwnerComponent().getModel("roleData"), "roleData");

                    this._pages[sPage] = oView;
                    oView.addStyleClass("sapUiNoContentPadding");
                    oApp.addPage(oView);
                }

                this.byId("landingSection").setVisible(false);
                oApp.setVisible(true);
                oApp.to(this._pages[sPage]);
            } catch (oError) {
                console.error("Failed to open view:", sViewName, oError);
                MessageToast.show("Unable to load page");
            }
        },

        _isAuthorized: function (sPage) {
            var oRoleModel = this.getOwnerComponent().getModel("roleData");
            var aRoles = (oRoleModel && oRoleModel.getProperty("/roles")) || [];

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
            return !sRequired || aRoles.indexOf(sRequired) > -1;
        },

        onItemSelect: function (oEvent) {
            var sKey = oEvent.getParameter("item").getKey();
            this._showPage(sKey);
        },

        onNavFinance: function () {
            this._showPage("finance");
        },

        onNavSpares: function () {
            this._showPage("spares");
        },

        onNavProject: function () {
            this._showPage("project");
        },

        onNavLogistics: function () {
            this._showPage("logistics");
        },

        onNavProjectHead: function () {
            this._showPage("projectHead");
        },

        onNavLogisticsHead: function () {
            this._showPage("logisticsHead");
        },

        onLogoPress: function () {
            if (this._pages) {
                Object.keys(this._pages).forEach(function (sKey) {
                    this._pages[sKey].destroy();
                }.bind(this));

                this._pages = {};
            }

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

        onExit: function () {
            if (this._carouselInterval) {
                clearInterval(this._carouselInterval);
            }
        },

        onToggleSideNav: function () {
            var oSideNav = this.byId("sideNavigation");
            oSideNav.setExpanded(!oSideNav.getExpanded());
        },

        showDashboardObjectPage: async function (sQprNumber) {
            var oApp = this.byId("appContainer");

            if (!this._pages) {
                this._pages = {};
            }

            if (!this._pages["dashboardObject"]) {
                var oView = await this.getOwnerComponent().runAsOwner(function () {
                    return XMLView.create({
                        id: this.createId("dashboardObject"),
                        viewName: "ns.mainviewckdcopy.view.DashboardObjectPage"
                    });
                }.bind(this));

                oView.setModel(this.getOwnerComponent().getModel());

                this._pages["dashboardObject"] = oView;
                oApp.addPage(oView);
            }

            this.byId("landingSection").setVisible(false);
            oApp.setVisible(true);

            this._pages["dashboardObject"]
                .getController()
                .loadData(sQprNumber);

            oApp.to(this._pages["dashboardObject"]);
        }

    });
});