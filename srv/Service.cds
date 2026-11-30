using ckd.qpr as db from '../db/schema';

service CKDQPRService {
    entity RoleAssignment as projection on db.RoleAssignment;
    entity QPRHeaderSet as projection on db.QPRHeader;
    entity QPRItemSet as projection on db.QPRItem;
    entity QPRDocumentSet as projection on db.QPRDocument;
    entity QPRApprovalSet as projection on db.QPRApproval;
    entity PackCondtionSet as projection on db.PackCondtion;
    entity PartConditionSet as projection on db.PartCondition;
    entity DefectNatureSet as projection on db.DefectNature;
    entity DefectConditionSet as projection on db.DefectCondition;
    entity Role_QPRNumberSet as projection on db.Role_QPRNumber;
    entity QPRApprvHeaderItemSet as projection on db.QPRApprvHeaderItem;
    entity SalesInvoiceSetSet as projection on db.SalesInvoiceSet;
    entity HeaderItemSetSet as projection on db.HeaderItemSet;
    entity QPRHeaderDraftSet as projection on db.QPRHeaderDraft;
    entity QPRItemDraftSet as projection on db.QPRItemDraft;
    entity QPRDocumentDraftSet as projection on db.QPRDocumentDraft;
    entity CommoditySet as projection on db.CommoditySet;
    entity RoleSpecificAssignmentSet as projection on db.RoleSpecificAssignment;
    entity QPRHeaderItemDashSet as projection on db.QPRHeaderItemDash;
    entity CaseDimensionSet as projection on db.CaseDimension;
    entity DepartmentSet as projection on db.Department;
}