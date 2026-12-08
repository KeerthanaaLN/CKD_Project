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

    // entity RoleSpecificAssignmentSet
    //     as projection on db.RoleSpecificAssignment;

    entity CaseDimensionSet
        as projection on db.CaseDimension;


    // =============================================
    // DRAFT RESPONSE
    // =============================================

    type DraftResponse {

        exist     : Boolean;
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

        ModelFamily : String(40);
        ModelCode   : String(40);
        CaseNumber  : String(20);

        BilledQty   : Decimal(15,3);
        ConsumedQty : Decimal(15,3);
        AvailableQty: Decimal(15,3);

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
    // SUBMIT QPR REQUEST
    // =============================================

    action submitQPR(

        Mail       : String(241),
        InvoiceNo  : String(10),
        SalesClaim : String(10),
        HeaderData : LargeString,
        ItemData   : LargeString

    ) returns SubmitQPRResponse;


    @readonly
entity QPRStageMasterSet
    as projection on db.QPRStageMaster;

@readonly
entity QPRStageApproverMappingSet
    as projection on db.QPRStageApproverMapping;

@readonly
entity QPRWorkflowTaskSet
    as projection on db.QPRWorkflowTask;


action getMyPendingQPRs(

    Mail  : String(241),
    Stage : String(2)

) returns many QPRHeaderSet;


type QPRDecisionItem {
    ItemNo     : String(4);
    DefectType : String(20);
}

type QPRDecisionResponse {
    success   : Boolean;
    message   : String(500);
    QprNumber : String(25);
    NextStage : String(2);
}

action processQPRAcceptance(
    Mail       : String(241),
    QprNumber  : String(25),
    InvoiceNo  : String(10),
    SalesClaim : String(10),
    Decision   : String(10),
    Remarks    : String(100),
    Items      : many QPRDecisionItem
) returns QPRDecisionResponse;

}