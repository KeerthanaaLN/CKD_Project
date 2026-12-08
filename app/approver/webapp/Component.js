sap.ui.define([
    "sap/ui/core/UIComponent",
    "sap/ui/model/json/JSONModel"
], function (UIComponent, JSONModel) {
    "use strict";

    return UIComponent.extend("ns.approver.Component", {

        metadata: {
            manifest: "json"
        },

        // =============================================
        // INITIALIZATION
        // =============================================

        init: function () {

            UIComponent.prototype.init.apply(
                this,
                arguments
            );

            // =========================================
            // USER MODEL
            // =========================================

            this.setModel(
                new JSONModel({
                    loginEmail: ""
                }),
                "user"
            );

            // =========================================
            // ROLE MODEL
            // =========================================

            this.setModel(
                new JSONModel({
                    roles: [],
                    loaded: false
                }),
                "roleData"
            );

            // =========================================
            // WORKFLOW MODEL
            // =========================================

            this.setModel(
                new JSONModel({
                    stage: "",
                    role: "",
                    routeTarget: ""
                }),
                "workflow"
            );

            // Initialize routing

            this.getRouter().initialize();

        },

        // =============================================
        // GET LOGGED-IN EMAIL
        // =============================================

        getLoggedInEmail: async function () {

            var oUserModel = this.getModel("user");

            var sEmail =
                oUserModel.getProperty("/loginEmail");

            // Return existing email if already loaded

            if (sEmail) {
                return sEmail;
            }

            // =========================================
            // LOCAL DEVELOPMENT
            // =========================================

            if (
                window.location.hostname === "localhost" ||
                window.location.hostname === "127.0.0.1"
            ) {

                sEmail =
                    "abinaya.kumanan@laderatechnology.com";

            }

            // =========================================
            // SAP BUILD WORK ZONE
            // =========================================

            else if (
                sap.ushell &&
                sap.ushell.Container
            ) {

                var oUserInfo =
                    await sap.ushell.Container
                        .getServiceAsync("UserInfo");

                if (
                    typeof oUserInfo.getEmail === "function"
                ) {

                    sEmail = oUserInfo.getEmail();

                }

                if (
                    !sEmail &&
                    typeof oUserInfo.getUser === "function"
                ) {

                    var oUser = oUserInfo.getUser();

                    if (
                        oUser &&
                        typeof oUser.getEmail === "function"
                    ) {

                        sEmail = oUser.getEmail();

                    }

                }

            }

            // =========================================
            // VALIDATE EMAIL
            // =========================================

            sEmail = String(sEmail || "").trim();

            if (!sEmail) {

                throw new Error(
                    "Unable to determine logged-in user email."
                );

            }

            // Store email in user model

            oUserModel.setProperty(
                "/loginEmail",
                sEmail
            );

            console.log(
                "Approver Login Email:",
                sEmail
            );

            return sEmail;

        }

    });

});