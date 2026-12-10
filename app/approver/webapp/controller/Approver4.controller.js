sap.ui.define(
  [
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageToast",
    "sap/m/MessageBox",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/m/HBox",
    "sap/m/Image",
    "sap/m/Button",
    "sap/ui/core/HTML",
  ],
  function (
    Controller,
    JSONModel,
    MessageToast,
    MessageBox,
    Filter,
    FilterOperator,
    HBox,
    Image,
    Button,
    HTML,
  ) {
    "use strict";
    const STAGE = "05";
    const eq = (key, value) => new Filter(key, FilterOperator.EQ, value);
    const identity = (r) =>
      JSON.stringify([r.QprNumber, r.InvoiceNo, r.SalesClaim]);
    return Controller.extend("ns.approver.controller.Approver4", {
      onInit() {
        this.getView().setModel(
          new JSONModel({
            email: "",
            authorized: false,
            remarks: "",
            selectedAssemblerId: "",
            selectedQPR: "",
            selectedInvoice: "",
            selectedSO: "",
            assemblerList: [],
            qprList: [],
            allRoleData: [],
            lineItems: [],
            activeParts: [],
            approveEnabled: false,
            rejectEnabled: false,
          }),
          "viewModel",
        );
        this.getOwnerComponent()
          .getRouter()
          .getRoute("RouteApprover4")
          .attachPatternMatched(this._loadRoleData, this);
      },
      _vm() {
        return this.getView().getModel("viewModel");
      },
      async _read(path, filters = [], parameters = {}) {
        const b = this.getOwnerComponent()
          .getModel()
          .bindList(path, undefined, undefined, filters, {
            ...parameters,
            $$groupId: "$direct",
          });
        try {
          const rows = [];
          while (true) {
            const contexts = await b.requestContexts(rows.length, 100);
            rows.push(...contexts.map((c) => c.getObject()));
            if (
              !contexts.length ||
              (b.isLengthFinal() && rows.length >= b.getLength())
            )
              return rows;
          }
        } finally {
          b.destroy();
        }
      },
      async _action(name, params) {
        const b = this.getOwnerComponent()
          .getModel()
          .bindContext("/" + name + "(...)");
        try {
          Object.entries(params).forEach(([k, v]) => b.setParameter(k, v));
          await b.execute("$direct");
          return b.getBoundContext()?.getObject();
        } finally {
          b.destroy();
        }
      },
      async _pending() {
        const result = await this._action("getMyPendingQPRs", {
          Mail: this.loginEmail,
          Stage: STAGE,
        });
        if (!Array.isArray(result?.value))
          throw new Error("Invalid pending QPR response");
        return result.value.filter(
          (r) => r.CurrentStep === STAGE && r.OverallStat === "PENDING",
        );
      },
      async _loadRoleData() {
        const v = this.getView(),
          m = this._vm();
        if (v.getBusy()) return;
        this.resetScreen();
        m.setProperty("/authorized", false);
        m.setProperty("/allRoleData", []);
        m.setProperty("/assemblerList", []);
        v.setBusy(true);
        try {
          this.loginEmail = await this.getOwnerComponent().getLoggedInEmail();
          m.setProperty("/email", this.loginEmail);
          const rows = (await this._pending()).map((r) => ({
            ...r,
            SelectionKey: identity(r),
          }));
          m.setSizeLimit(Math.max(100, rows.length));
          m.setProperty("/allRoleData", rows);
          m.setProperty(
            "/assemblerList",
            Array.from(
              new Map(
                rows.map((r) => [
                  r.AssemblerId,
                  {
                    AssemblerId: r.AssemblerId,
                    AssemblerName: r.AssemblerName,
                  },
                ]),
              ).values(),
            ),
          );
          m.setProperty("/authorized", true);
          if (!rows.length)
            MessageToast.show("No pending QPRs assigned to you.");
        } catch (e) {
          MessageBox.error(e.message);
        } finally {
          v.setBusy(false);
        }
      },
      _clearDetails() {
        const m = this._vm();
        this._loadedKey = null;
        this._selectOnLoad = false;
        ["lineItems", "activeParts"].forEach((k) => m.setProperty("/" + k, []));
        m.setProperty("/remarks", "");
        m.setProperty("/approveEnabled", false);
        m.setProperty("/rejectEnabled", false);
        this.byId("lineItemTable4").removeSelections(true);
      },
      resetScreen() {
        const m = this._vm();
        this._clearDetails();
        [
          "selectedAssemblerId",
          "selectedQPR",
          "selectedInvoice",
          "selectedSO",
        ].forEach((k) => m.setProperty("/" + k, ""));
        m.setProperty("/qprList", []);
      },
      onAssemblerChange(e) {
        const key = e.getSource().getSelectedKey(),
          m = this._vm();
        this.resetScreen();
        const valid = m
          .getProperty("/assemblerList")
          .some((r) => r.AssemblerId === key);
        m.setProperty("/selectedAssemblerId", valid ? key : "");
        if (!valid) e.getSource().setValue("");
        m.setProperty(
          "/qprList",
          valid
            ? m.getProperty("/allRoleData").filter((r) => r.AssemblerId === key)
            : [],
        );
      },
      _selected() {
        const m = this._vm();
        return m
          .getProperty("/qprList")
          .find((r) => r.SelectionKey === m.getProperty("/selectedQPR"));
      },
      onQPRChange(e) {
        this._clearDetails();
        const m = this._vm();
        m.setProperty("/selectedQPR", e.getSource().getSelectedKey());
        const r = this._selected();
        m.setProperty("/selectedInvoice", r?.InvoiceNo || "");
        m.setProperty("/selectedSO", r?.SalesClaim || "");
      },
      _filters(r) {
        return [
          eq("QprNumber", r.QprNumber),
          eq("InvoiceNo", r.InvoiceNo),
          eq("SalesClaim", r.SalesClaim),
        ];
      },
      async onGoPress() {
        const v = this.getView(),
          m = this._vm(),
          r = this._selected();
        if (v.getBusy()) return;
        if (!m.getProperty("/authorized") || !r) {
          MessageToast.show("Select an authorized QPR");
          return;
        }
        this._clearDetails();
        v.setBusy(true);
        try {
          if (!(await this._pending()).some((p) => identity(p) === identity(r)))
            throw new Error("QPR is no longer assigned to you");
          const rows = await this._read("/QPRApprvHeaderItemSet", [
            ...this._filters(r),
            eq("CurrentStep", STAGE),
            eq("OverallStat", "PENDING"),
          ]);
          if (!rows.length) {
            MessageToast.show("No pending items");
            return;
          }
          const docs = await this._read("/QPRDocumentSet", this._filters(r), {
            $select:
              "QprNumber,InvoiceNo,SalesClaim,ItemNum,DocumentId,Filename,Mimetype,FileType",
          });
          docs.forEach((d) => (d.MediaURL = this._mediaURL(d)));
          rows.forEach((row) => {
            row.Images = docs.filter(
              (d) => String(d.ItemNum).trim() === String(row.ItemNo).trim(),
            );
          });
          m.setSizeLimit(
            Math.max(100, rows.length, m.getProperty("/allRoleData").length),
          );
          this._selectOnLoad = true;
          m.setProperty("/lineItems", rows);
          this._loadedKey = identity(r);
          this.byId("lineItemTable4").selectAll();
          m.setProperty("/approveEnabled", true);
          m.setProperty("/rejectEnabled", true);
        } catch (e) {
          this._clearDetails();
          MessageBox.error(e.message);
        } finally {
          v.setBusy(false);
        }
      },
      onTableUpdateFinished(e) {
        if (this._selectOnLoad && this._vm().getProperty("/lineItems").length) {
          e.getSource().selectAll();
          this._selectOnLoad = false;
        }
      },
      onSelectionChange(e) {
        this._vm().setProperty(
          "/approveEnabled",
          !!this._loadedKey && e.getSource().getSelectedItems().length > 0,
        );
      },
      _payload(decision) {
        const m = this._vm(),
          r = this._selected(),
          rows = m.getProperty("/lineItems"),
          remarks = m.getProperty("/remarks").trim();
        if (
          !m.getProperty("/authorized") ||
          !r ||
          this._loadedKey !== identity(r) ||
          !rows.length
        )
          throw new Error("Load an assigned QPR first");
        if (!remarks || remarks.length > 100)
          throw new Error("Enter remarks (maximum 100 characters)");
        const selected = new Set(
          this.byId("lineItemTable4")
            .getSelectedItems()
            .map((i) => i.getBindingContext("viewModel").getObject().ItemNo),
        );
        if (decision === "APPROVE" && !selected.size)
          throw new Error("Select at least one item");
        const items = rows.map((row) => {
          const Accepted = decision === "APPROVE" && selected.has(row.ItemNo);
          if (!Accepted) return { ItemNo: row.ItemNo, Accepted };
          const qty = Number(row.DispatchQty),
            approved = Number(row.ApprvdQty);
          if (
            String(row.DispatchQty ?? "").trim() === "" ||
            !Number.isFinite(qty) ||
            !Number.isFinite(approved) ||
            qty < 0 ||
            qty < approved ||
            Math.abs(qty * 1000 - Math.round(qty * 1000)) > 0.000001
          )
            throw new Error(
              "Invalid Dispatch Quantity for item " +
                row.ItemNo +
                ". Must be at least " +
                approved,
            );
          if (!row.ModelCode)
            throw new Error("Select Part Number for item " + row.ItemNo);
          return {
            ItemNo: row.ItemNo,
            Accepted,
            DispatchQty: qty,
            ModelCode: row.ModelCode,
            ModelDesc: row.ModelDesc || "",
          };
        });
        return {
          Mail: this.loginEmail,
          QprNumber: r.QprNumber,
          InvoiceNo: r.InvoiceNo,
          SalesClaim: r.SalesClaim,
          Stage: STAGE,
          Decision: decision,
          Remarks: remarks,
          Items: items,
        };
      },
      onApprove() {
        this._confirm("APPROVE");
      },
      onReject() {
        this._confirm("REJECT");
      },
      _confirm(decision) {
        try {
          this._payload(decision);
        } catch (e) {
          MessageBox.warning(e.message);
          return;
        }
        MessageBox.confirm(
          decision === "APPROVE"
            ? "Approve selected items?"
            : "Reject all pending items?",
          {
            onClose: (a) => {
              if (a === MessageBox.Action.OK) this._process(decision);
            },
          },
        );
      },
      async _process(decision) {
        const v = this.getView();
        if (v.getBusy()) return;
        v.setBusy(true);
        try {
          const payload = this._payload(decision);
          const result = await this._action("processQPRApproval", payload);
          if (result?.success !== true)
            throw new Error(result?.message || "Processing failed");
          this.resetScreen();
          MessageBox.success(result.message || "QPR processed", {
            onClose: () => this._loadRoleData(),
          });
        } catch (e) {
          MessageBox.error(e.message);
        } finally {
          v.setBusy(false);
        }
      },
      onDispatchQtyChange(e) {
        const input = e.getSource(),
          ctx = input.getBindingContext("viewModel"),
          value = e.getParameter("value"),
          row = ctx.getObject();
        const qty = Number(value),
          approved = Number(row.ApprvdQty);
        const valid =
          value.trim() !== "" &&
          Number.isFinite(qty) &&
          Number.isFinite(approved) &&
          qty >= 0 &&
          qty >= approved;
        ctx.getModel().setProperty(ctx.getPath() + "/DispatchQty", value);
        input.setValueState(valid ? "None" : "Error");
        input.setValueStateText(
          valid ? "" : "Dispatch Quantity must be at least " + approved,
        );
      },
      async onPartValueHelp(e) {
        const ctx = e.getSource().getBindingContext("viewModel"),
          m = this._vm(),
          v = this.getView();
        if (v.getBusy()) return;
        this._oSelectedPartRowContext = ctx;
        m.setProperty("/activeParts", []);
        if (!ctx.getObject().Plant) {
          MessageToast.show("Plant is missing");
          return;
        }
        v.setBusy(true);
        try {
          const parts = await this._read("/ActivePartSet", [
            eq("Plant", ctx.getObject().Plant),
          ]);
          m.setSizeLimit(
            Math.max(
              100,
              parts.length,
              m.getProperty("/lineItems").length,
              m.getProperty("/allRoleData").length,
            ),
          );
          m.setProperty("/activeParts", parts);
          const dialog = this.byId("activePartDialog4");
          dialog.getBinding("items").filter([]);
          dialog.open();
        } catch (e) {
          MessageBox.error(e.message);
        } finally {
          v.setBusy(false);
        }
      },
      onPartSearch(e) {
        const value = (e.getParameter("value") || "").trim();
        e.getSource()
          .getBinding("items")
          .filter(
            value
              ? [
                  new Filter({
                    filters: [
                      new Filter("Material", FilterOperator.Contains, value),
                      new Filter(
                        "MaterialDesc",
                        FilterOperator.Contains,
                        value,
                      ),
                    ],
                    and: false,
                  }),
                ]
              : [],
          );
      },
      onPartConfirm(e) {
        const item = e.getParameter("selectedItem"),
          ctx = this._oSelectedPartRowContext;
        if (item && ctx) {
          const part = item.getBindingContext("viewModel").getObject();
          const m = this._vm();
          m.setProperty(ctx.getPath() + "/ModelCode", part.Material);
          m.setProperty(ctx.getPath() + "/ModelDesc", part.MaterialDesc || "");
        }
        this._oSelectedPartRowContext = null;
      },
      onPartCancel() {
        this._oSelectedPartRowContext = null;
      },
      _mediaURL(d) {
        const literal = (v) =>
          "'" + encodeURIComponent(String(v).replace(/'/g, "''")) + "'";
        return (
          "/odata/v4/ckdqpr/QPRDocumentSet(" +
          ["InvoiceNo", "SalesClaim", "QprNumber", "ItemNum", "DocumentId"]
            .map((k) => k + "=" + literal(d[k]))
            .join(",") +
          ")/Value"
        );
      },
      _images(a) {
        return (a || []).filter((d) =>
          String(d.Mimetype || "")
            .toLowerCase()
            .startsWith("image/"),
        );
      },
      _videos(a) {
        return (a || []).filter((d) =>
          String(d.Mimetype || "")
            .toLowerCase()
            .startsWith("video/"),
        );
      },
      hasImage(a) {
        return this._images(a).length > 0;
      },
      getFirstImage(a) {
        return this._images(a)[0]?.MediaURL || "";
      },
      getImageCount(a) {
        const n = this._images(a).length;
        return n > 1 ? "+" + (n - 1) : "";
      },
      hasMultipleImages(a) {
        return this._images(a).length > 1;
      },
      hasVideo(a) {
        return this._videos(a).length > 0;
      },
      getVideoName(a) {
        return this._videos(a)[0]?.Filename || "";
      },
      onImagePreviewAll(e) {
        const docs =
          e.getSource().getBindingContext("viewModel")?.getObject().Images ||
          [];
        if (!docs.length) return;
        this._aPreviewDocuments = docs;
        const dialog = this.byId("imagePreviewDialog4");
        dialog.destroyContent();
        docs.forEach((d) => {
          const box = new HBox({
            alignItems: "Center",
            justifyContent: "Center",
            width: "100%",
          });
          if (this.hasImage([d]))
            box.addItem(
              new Image({
                src: d.MediaURL,
                width: "450px",
                height: "300px",
                densityAware: false,
              }),
            );
          else if (this.hasVideo([d])) {
            const video = document.createElement("video");
            video.controls = true;
            video.preload = "metadata";
            video.style.width = "450px";
            video.style.maxHeight = "300px";
            video.src = d.MediaURL;
            box.addItem(new HTML({ content: video.outerHTML }));
          }
          box.addItem(
            new Button({
              icon: "sap-icon://download",
              press: () => this._downloadFile(d),
            }),
          );
          dialog.addContent(box);
        });
        dialog.open();
      },
      async _downloadFile(d) {
        try {
          const response = await fetch(d.MediaURL, {
            credentials: "same-origin",
          });
          if (!response.ok) throw new Error("Download failed");
          const url = URL.createObjectURL(await response.blob()),
            a = document.createElement("a");
          a.href = url;
          a.download = d.Filename || "attachment";
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (e) {
          MessageToast.show(e.message);
        }
      },
      async onDownloadAll() {
        for (const d of this._aPreviewDocuments || [])
          await this._downloadFile(d);
      },
      onClosePreview() {
        const d = this.byId("imagePreviewDialog4");
        d.close();
        d.destroyContent();
        this._aPreviewDocuments = [];
      },
      formatDate(v) {
        if (!v) return "";
        const d = new Date(v);
        return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB");
      },
      onRefresh() {
        this._loadRoleData();
      },
      onBack() {
        this.getOwnerComponent()
          .getRouter()
          .navTo("Routeapprover_main", {}, true);
      },
      onExit() {
        this.getOwnerComponent()
          .getRouter()
          .getRoute("RouteApprover4")
          .detachPatternMatched(this._loadRoleData, this);
      },
    });
  },
);
