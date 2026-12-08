
sap.ui.define([
    "sap/ui/core/UIComponent",
    "ns/ckdms/model/models",
    "sap/ui/model/json/JSONModel"
], function (UIComponent, models, JSONModel) {

    "use strict";

    return UIComponent.extend("ns.ckdms.Component", {

        metadata: {
            manifest: "json",
            interfaces: [
                "sap.ui.core.IAsyncContentCreation"
            ]
        },

        init: function () {

            UIComponent.prototype.init.apply(
                this,
                arguments
            );

            this.setModel(
                models.createDeviceModel(),
                "device"
            );

            this.setModel(
                new JSONModel({
                    loginEmail: ""
                }),
                "user"
            );

            this.getRouter().initialize();
        },

        // =============================================
        // GET LOGGED-IN USER EMAIL
        // =============================================

        getLoggedInEmail: async function () {

            var oUserModel = this.getModel("user");

            var sEmail =
                oUserModel.getProperty("/loginEmail");

            if (sEmail) {
                return sEmail;
            }

            // =========================================
            // LOCAL DEVELOPMENT ONLY
            // =========================================

            var bLocal = [
                "localhost",
                "127.0.0.1"
            ].includes(window.location.hostname);

            if (bLocal) {

                sEmail =
                    "abinaya.kumanan@laderatechnology.com";

                oUserModel.setProperty(
                    "/loginEmail",
                    sEmail
                );

                return sEmail;
            }

            // =========================================
            // SAP BUILD WORK ZONE
            // =========================================

            var oContainer =
                sap.ushell && sap.ushell.Container;

            if (!oContainer) {

                throw new Error(
                    "Work Zone user service is unavailable."
                );
            }

            var oUserInfo =
                await oContainer.getServiceAsync(
                    "UserInfo"
                );

            if (typeof oUserInfo.getEmail === "function") {

                sEmail = oUserInfo.getEmail();

            } else if (
                typeof oUserInfo.getUser === "function"
            ) {

                sEmail = oUserInfo.getUser().getEmail();
            }

            sEmail = String(sEmail || "").trim();

            if (!sEmail) {

                throw new Error(
                    "Logged-in user email is unavailable."
                );
            }

            oUserModel.setProperty(
                "/loginEmail",
                sEmail
            );

            return sEmail;
        }

    });

});
