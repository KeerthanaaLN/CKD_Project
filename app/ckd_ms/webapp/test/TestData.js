
sap.ui.define([], function () {
    "use strict";

    return {

        fillAll: function (oController) {

            // Allow only local testing
            if (!["localhost", "127.0.0.1"].includes(
                window.location.hostname
            )) {
                throw new Error("Local testing only.");
            }

            const oModel = oController
                .getView()
                .getModel("ckdModel");

            const aRecords =
                oModel.getProperty("/headerItemRecords") || [];

            if (!aRecords.length) {
                alert("Select Invoice and click Go first.");
                return;
            }

            // Find three different parts from the same model family

            const aFamilies = [...new Set(
                aRecords.map(r => r.ModelFamily)
            )];

            let aSelectedRecords = [];

            for (const sFamily of aFamilies) {

                const aFamilyRecords = aRecords.filter(r =>
                    r.ModelFamily === sFamily &&
                    Number(r.AvailableQty ?? r.BilledQty) >= 1
                );

                const aUniqueParts = Array.from(
                    new Map(
                        aFamilyRecords.map(r => [
                            r.ModelCode, r
                        ])
                    ).values()
                );

                if (aUniqueParts.length >= 3) {

                    aSelectedRecords =
                        aUniqueParts.slice(0, 3);

                    break;
                }
            }

            if (aSelectedRecords.length < 3) {
                alert("Three available parts not found.");
                return;
            }

            // Create three empty line items

            const aItems = Array.from(
                { length: 3 },
                () => oController._createEmptyItem()
            );

            oModel.setProperty("/items", aItems);

            // Create event for existing controller functions

            function createEvent(iIndex, sKey) {

                return {
                    getSource: function () {

                        return {
                            getSelectedKey: () => sKey,

                            getBindingContext: () =>
                                oModel.createBindingContext(
                                    "/items/" + iIndex
                                )
                        };
                    }
                };
            }

            // Automatically fill three line items

            aSelectedRecords.forEach(function (oRecord, i) {

                const sPath = "/items/" + i;

                // Model Family and Model Group

                oController.onModelFamilyChange(
                    createEvent(i, oRecord.ModelFamily)
                );

                // Part Number and Description

                oController._selectPart(
                    createEvent(i, oRecord.ModelCode),
                    oRecord.ModelCode
                );

                // Case Number and HU Number

                oController.onCaseNumberChange(
                    createEvent(i, oRecord.CaseNumber)
                );

                // Quantity details

                oModel.setProperty(
                    sPath + "/BilledQty",
                    oRecord.BilledQty
                );

                oModel.setProperty(
                    sPath + "/ConsumedQty",
                    oRecord.ConsumedQty || 0
                );

                oModel.setProperty(
                    sPath + "/AvailableQty",
                    oRecord.AvailableQty ?? oRecord.BilledQty
                );

                oModel.setProperty(
                    sPath + "/ClaimQty",
                    "20"
                );

                // Part Condition

                oModel.setProperty(
                    sPath + "/PartCond",
                    "Not Good"
                );

                // Packaging Condition

                oModel.setProperty(
                    sPath + "/PackagingCond",
                    ["Damaged", "Good", "Partial"][i]
                );

                // Nature of Defect

                oModel.setProperty(
                    sPath + "/NatureDefect",
                    ["Damage", "Rust", "Wrong Parts"][i]
                );

                // Replacement / Rework

                oModel.setProperty(
                    sPath + "/ReplRework",
                    ["Replacement", "Rework", "Replacement"][i]
                );

                // Ownership

                oModel.setProperty(
                    sPath + "/Ownership",
                    "QPR Responsible-RE"
                );

                oModel.setProperty(
                    sPath + "/OwnershipName",
                    "Royal Enfield"
                );

                // Remarks

                oModel.setProperty(
                    sPath + "/Remarks",
                    "Local testing - Item " + (i + 1)
                );

            });

            oModel.refresh(true);

            console.table(
                oModel.getProperty("/items")
            );

            console.log(
                "Three line items filled successfully."
            );

        }

    };

});
