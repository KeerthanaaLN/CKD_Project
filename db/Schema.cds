namespace ckd.qpr;


entity RoleAssignment {
    key MailAddress : String(241);
    key NewRole     : String(100);

        OldRole     : String(100);
        CreatedBy   : String(241);
}

entity SalesInvoiceSet {
    key Mail       : String(241) not null;
    key SalesOrder : String(10) not null;
    key InvoiceNo  : String(10) not null;
}

entity HeaderItemSet {

    key Mail          : String(241);
    key InvoiceNo     : String(10);
    key SalesClaim    : String(10);
    key ModelFamily   : String(40);
    key ModelCode     : String(40);
    key CaseNumber    : String(20);

        AssemblerId   : String(20);
        AssemblerName : String(100);

        Country       : String(50);
        CountryCode   : String(5);

        CurrencySd    : String(5);
        Currency      : String(5);

        ModelGroup    : String(10);
        ModelDesc     : String(150);

        HuNumber      : String(20);

        BilledQty     : Decimal(15, 3);

        Uom           : String(5);

}

entity QPRRequestDraft {

    key Mail        : String(241) not null;
    key InvoiceNo   : String(10) not null;
    key SalesClaim  : String(10) not null;

        HeaderData  : LargeString;
        ItemData    : LargeString;

        DraftStatus : String(20) default 'DRAFT';

        CreatedBy   : String(241);
        CreatedAt   : Timestamp;

        ModifiedBy  : String(241);
        ModifiedAt  : Timestamp;
}

entity QPRInvoiceCounter {

    key InvoiceNo       : String(10) not null;
    key SalesClaim      : String(10) not null;

        ProcessingCount : Integer not null default 0;

        LastProcessedAt : Timestamp;

}

entity QPRHeader {
        TotalMatCostRe  : Decimal(16, 3) not null;
        AssemblerId     : String(20) not null;
        TotalMatCostAs  : Decimal(16, 3) not null;
        CreatedBy       : String(241) not null;
        TotalFrtCostRe  : Decimal(16, 3) not null;
        ModeOfTrnsprt   : String(20) not null;
        TotalFrtCostAs  : Decimal(16, 3) not null;
        Country         : String(50) not null;
        CurrencySd      : String(5) not null;
        CountryCode     : String(5) not null;
        AssemblerName   : String(100) not null;
        Mail            : String(241) not null;
    key QprNumber       : String(25) not null;
    key SalesClaim      : String(10) not null;
        Status          : String(1) not null;
    key InvoiceNo       : String(10) not null;
        Plant           : String(4) not null;
        Department      : String(50) not null;
        ContRecptDate   : DateTime;
        UnpackDate      : DateTime;
        Currency        : String(5) not null;
        CurrentStep     : String(2) not null;
        OverallStat     : String(20) not null;
        ReqRaiseDate    : DateTime;
        ProcessingCount : Integer not null;
}

entity QPRDocument {

    key InvoiceNo  : String(10) not null;
    key SalesClaim : String(10) not null;
    key QprNumber  : String(25) not null;
    key ItemNum    : String(4) not null;
    key DocumentId : String(20) not null;

        Filename   : String(255) not null;
        FileType   : String(10) not null;

        @Core.IsMediaType
        Mimetype   : String(100) not null;

        @Core.MediaType                  : Mimetype
        @Core.ContentDisposition.Filename: Filename
        Value      : LargeBinary not null;

        Comments   : String(500);
}

entity QPRStageMaster {

    key Stage       : String(2) not null;

        StageName   : String(100) not null;
        RoleName    : String(100) not null;
        ScreenName  : String(100);
        NextStage   : String(2);
        IsFinal     : Boolean default false;
        Active      : Boolean default true;

}

entity QPRStageApproverMapping {

    key AssemblerId  : String(20) not null;
    key Stage        : String(2) not null;
    key ApproverMail : String(241) not null;

        Active       : Boolean default true;
        CreatedBy    : String(241);
        CreatedAt    : Timestamp;

}

entity QPRWorkflowTask {

    key TaskId       : UUID;

        QprNumber    : String(25) not null;
        InvoiceNo    : String(10) not null;
        SalesClaim   : String(10) not null;

        AssemblerId  : String(20);
        Stage        : String(2) not null;
        StageName    : String(100);
        ApproverMail : String(241) not null;
        RoleName     : String(100);

        TaskStatus   : String(20) default 'PENDING';

        AssignedAt   : Timestamp;
        ActionAt     : Timestamp;
        ActionBy     : String(241);
        Remarks      : String(500);

}

entity QPRApproval {

    key QprNumber   : String(25) not null;
    key InvoiceNo   : String(10) not null;
    key SalesClaim  : String(10) not null;
    key SequenceNo  : Integer not null;

        FromStep    : String(2) not null;
        ToStep      : String(2) not null;

        Status      : String(15) not null;

        CreatedDate : DateTime;
        CreatedTime : Time;

        CreatedBy   : String(241) not null;
        Remarks     : String(500);

}


entity Role_QPRNumber {
    key QprNumber     : String(25) not null;
        ModeOfTrnsprt : String(20) not null;
        AssemblerId   : String(10) not null;
        InvoiceNo     : String(10) not null;
        Step          : String(2) not null;
    key SalesOrder    : String(10) not null;
        AssemblerName : String(35) not null;
        TotalFrtCost  : Decimal(16, 3) not null;
        Mail          : String(241) not null;
        TotalMatCost  : Decimal(16, 3) not null;
        Currency      : String(5) not null;
}

entity QPRApprvHeaderItem {
        BilledQty               : Decimal(15, 3) not null;
        ClaimQty                : Decimal(15, 3) not null;
        ApprvdQty               : Decimal(15, 3) not null default 0;
        DispatchQty             : Decimal(15, 3) not null default 0;
        AcknldgQty              : Decimal(15, 3) not null default 0;
        Approval1               : String(241) not null;
        LogCostUpdBy            : String(241);
        AwbNumber               : String(20) not null;
        LogCostUpdDt            : DateTime;
        FinanceRem              : String(200) not null;
        QualityHeadRemarks      : String(200) not null;
        Approval2               : String(241) not null;
        Commodity               : String(100) not null;
        FinUpdDate              : DateTime;
        Approval3               : String(241) not null;
        FinUpdBy                : String(241) not null;
        LogisticsCostingRemarks : String(100) not null;
        Approval4               : String(241) not null;
        SparesRem               : String(200) not null;
        Uom                     : String(5) not null;
        Approval5               : String(241) not null;
        SparesUpdDt             : DateTime;
        WeightEa                : Decimal(14, 4) not null;
        InvoiceNew              : String(10) not null;
        SparesUpdBy             : String(241) not null;
        ProjectPartsRem         : String(200) not null;
        TotalMatCostRe          : Decimal(16, 3) not null;
        DateApproved1           : DateTime;
        ProjectPartsUpdDt       : DateTime;
        Ownership               : String(30) not null;
        ProjectPartsUpdBy       : String(241) not null;
        DateApproved2           : DateTime;
        DcdShipmentRem          : String(200) not null;
        DcdShipUpdDt            : DateTime;
        TotalMatCostAs          : Decimal(16, 3) not null;
        DateApproved3           : DateTime;
        DcdShipmentUpdBy        : String(241) not null;
        AcknowledgedBy          : String(241) not null;
        OwnershipName           : String(50) not null;
        AcknowledgedDt          : DateTime;
        DateApproved4           : DateTime;
        AcknowledgedRem         : String(200) not null;
        TotalFrtCostRe          : Decimal(16, 3) not null;
        Country                 : String(50) not null;
        QprAcceptRem            : String(200) not null;
        CkdQualityRem           : String(200) not null;
        DateApproved5           : DateTime;
        TotalFrtCostAs          : Decimal(16, 3) not null;
        SalesClaimNew           : String(10) not null;
        TotalWeight             : Decimal(14, 4) not null;
        CreatedBy               : String(241) not null;
        UnitCostSd              : Decimal(16, 3) not null;
        Mail                    : String(241) not null;
        CurrencySd              : String(5) not null;
        ModeOfTrnsprt           : String(20) not null;
        UpdCaseNumber           : String(20) not null;
        ReplRework              : String(20) not null;
        CountryCode             : String(5) not null;
        QualityRemarks          : String(100) not null;
    key ItemNo                  : String(4) not null;
        Plant                   : String(4) not null;
        DispatchPlant           : String(4) not null;
    key SalesClaim              : String(10) not null;
        AssemblerId             : String(20) not null;
        ProjectComments         : String(100) not null;
    key QprNumber               : String(25) not null;
        UnitCost                : Decimal(16, 3) not null;
        ApprovalFlag            : Boolean not null;
        DefectType              : String(20) not null;
        ModelFamily             : String(40) not null;
        ModelGroup              : String(10) not null;
        PartialApproval         : Boolean not null;
        CaseNumber              : String(20) not null;
        DispatchDate            : DateTime;
        HuNumber                : String(50) not null;
        Currency                : String(5) not null;
        ModelCode               : String(40) not null;
        ModelDesc               : String(150) not null;
        CurrentStep             : String(2) not null;
        OverallStat             : String(20) not null;
        PartCond                : String(20) not null;
        PackagingCond           : String(20) not null;
        NatureDefect            : String(50) not null;
        Remarks                 : String(100) not null;
    key InvoiceNo               : String(10) not null;
        ContRecptDate           : DateTime;
        UnpackDate              : DateTime;
        AssemblerName           : String(100) not null;
        Department              : String(50) not null;
        ReqRaiseDate            : DateTime;
}

entity QPRDocumentDraft {
    key ItemNum    : String(4) not null;
        Filename   : String(100) not null;
    key InvoiceNo  : String(10) not null;
    key SalesClaim : String(10) not null;
    key DocumentId : String(4) not null;
        FileType   : String(4) not null;
        Value      : LargeBinary not null;
        Mimetype   : String(100) not null;
        Comments   : String(500) not null;
}

entity CaseDimension {
    key QprNumber     : String(25) not null;
        UnitOfMeasure : String(3) not null;
    key NewCaseNumber : String(20) not null;
        Length        : Decimal(13, 3) not null;
        Breadth       : Decimal(13, 3) not null;
        Height        : Decimal(13, 3) not null;
        GrossWeight   : Decimal(14, 4) not null;
        DimensBox     : String(30) not null;
}
