using ckd.qpr as db from '../db/schema';

@cds.server.body_parser.limit: '100mb'

service CKDQPRService {

    // =============================================
    // ENTITY PROJECTIONS
    // =============================================

    entity RoleAssignment
        as projection on db.RoleAssignment;

    @readonly
    entity QPRHeaderSet
        as projection on db.QPRHeader;

    @readonly
    entity QPRApprvHeaderItemSet
        as projection on db.QPRApprvHeaderItem;

    @readonly
    entity QPRDocumentSet
        as projection on db.QPRDocument;

    entity QPRApprovalSet
        as projection on db.QPRApproval;

    entity Role_QPRNumberSet
        as projection on db.Role_QPRNumber;

    @readonly
    entity SalesInvoiceSetSet
        as projection on db.SalesInvoiceSet;

    @readonly
    entity HeaderItemSetSet
        as projection on db.HeaderItemSet;

    entity QPRDocumentDraftSet
        as projection on db.QPRDocumentDraft;

    entity CaseDimensionSet
        as projection on db.CaseDimension;


    // =============================================
    // WORKFLOW ENTITY PROJECTIONS
    // =============================================

    @readonly
    entity QPRStageMasterSet
        as projection on db.QPRStageMaster;

    @readonly
    entity QPRStageApproverMappingSet
        as projection on db.QPRStageApproverMapping;

    @readonly
    entity QPRWorkflowTaskSet
        as projection on db.QPRWorkflowTask;


    // =============================================
    // DRAFT RESPONSE
    // =============================================

    type DraftResponse {

        exist      : Boolean;
        HeaderData : LargeString;
        ItemData   : LargeString;
        ModifiedAt : Timestamp;

    }


    // =============================================
    // SAVE QPR DRAFT
    // =============================================

    action saveQPRDraft(

        Mail       : String(241),
        InvoiceNo  : String(10),
        SalesClaim : String(10),
        HeaderData : LargeString,
        ItemData   : LargeString

    ) returns Boolean;


    // =============================================
    // FETCH QPR DRAFT
    // =============================================

    action getQPRDraft(

        Mail       : String(241),
        InvoiceNo  : String(10),
        SalesClaim : String(10)

    ) returns DraftResponse;


    // =============================================
    // DELETE QPR DRAFT
    // =============================================

    action deleteQPRDraft(

        Mail       : String(241),
        InvoiceNo  : String(10),
        SalesClaim : String(10)

    ) returns Boolean;


    // =============================================
    // AVAILABLE CLAIM QUANTITY RESPONSE
    // =============================================

    type ClaimQuantityResponse {

        ModelFamily  : String(40);
        ModelCode    : String(40);
        CaseNumber   : String(20);

        BilledQty    : Decimal(15,3);
        ConsumedQty  : Decimal(15,3);
        AvailableQty : Decimal(15,3);

    }


    // =============================================
    // FETCH AVAILABLE CLAIM QUANTITY
    // =============================================

    action getAvailableClaimQuantity(

        Mail       : String(241),
        InvoiceNo  : String(10),
        SalesClaim : String(10)

    ) returns many ClaimQuantityResponse;


    // =============================================
    // QPR SUBMISSION RESPONSE
    // =============================================

    type SubmitQPRResponse {

        success         : Boolean;
        message         : String(500);
        QprNumber       : String(25);
        ProcessingCount : Integer;
        SubmittedItems  : Integer;
        SubmittedDocs   : Integer;

    }


    // =============================================
    // ASSEMBLER - SUBMIT QPR REQUEST
    // =============================================

    action submitQPR(

        Mail       : String(241),
        InvoiceNo  : String(10),
        SalesClaim : String(10),
        HeaderData : LargeString,
        ItemData   : LargeString

    ) returns SubmitQPRResponse;


    // =============================================
    // COMMON FETCH PENDING QPRS
    // FOR ALL APPROVERS
    // =============================================

    action getMyPendingQPRs(

        Mail  : String(241),
        Stage : String(2)

    ) returns many QPRHeaderSet;


    // =============================================
    // COMMON QPR APPROVAL ITEM INPUT
    // =============================================

    type QPRApprovalItemInput {

    // Line Item Identification
    ItemNo          : String(4) not null;

    // Approval Decision
    Accepted        : Boolean;
    DefectType      : String(20);

    // Quantity Details
    ApprvdQty       : Decimal(15,3);
    DispatchQty     : Decimal(15,3);
    AcknldgQty      : Decimal(15,3);

    // Part Number Details - Approver 4
    ModelCode       : String(40);
    ModelDesc       : String(150);

    // Manufacturing Quality Details
    Commodity       : String(100);
    Ownership       : String(30);

    // Cost Details
    UnitCost        : Decimal(16,3);
    UnitCostSd      : Decimal(16,3);
    CurrencySd      : String(5);
    TotalMatCostRe  : Decimal(16,3);
    TotalMatCostAs  : Decimal(16,3);

    // Weight Details
    WeightEa        : Decimal(14,4);
    TotalWeight     : Decimal(14,4);

    // Logistics and Shipment Details
    AwbNumber       : String(20);
    InvoiceNew      : String(10);
    SalesClaimNew   : String(10);
    UpdCaseNumber   : String(20);
    DispatchPlant   : String(4);
    DispatchDate    : DateTime;

    // Project Details
    ProjectComments : String(100);

    // Optional Item Level Remarks
    Remarks         : String(200);

}


    // =============================================
    // COMMON QPR APPROVAL RESPONSE
    // =============================================

    type QPRApprovalResponse {

        success       : Boolean;
        message       : String(500);

        QprNumber     : String(25);
        InvoiceNo     : String(10);
        SalesClaim    : String(10);

        CurrentStage  : String(2);
        NextStage     : String(2);

        ApprovedItems : Integer;
        RejectedItems : Integer;

        OverallStat   : String(20);

    }


    // =============================================
    // ONE COMMON ACTION FOR ALL APPROVERS
    // =============================================

    action processQPRApproval(

        Mail       : String(241) not null,

        QprNumber  : String(25) not null,

        InvoiceNo  : String(10) not null,

        SalesClaim : String(10) not null,

        Stage      : String(2) not null,

        Decision   : String(10) not null,

        Remarks    : String(200),

        

        Items      : many QPRApprovalItemInput

    ) returns QPRApprovalResponse;

}