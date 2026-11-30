namespace ckd.qpr;
 
entity QPRHeader {
    TotalMatCostRe : Decimal(16, 3) not null;
    AssemblerId : String(10) not null;
    TotalMatCostAs : Decimal(16, 3) not null;
    CreatedBy : String(241) not null;
    TotalFrtCostRe : Decimal(16, 3) not null;
    ModeOfTrnsprt : String(20) not null;
    TotalFrtCostAs : Decimal(16, 3) not null;
    Country : String(50) not null;
    CurrencySd : String(5) not null;
    CountryCode : String(3) not null;
    AssemblerName : String(35) not null;
    Mail : String(132) not null;
    QprNumber : String(25) not null;
    key SalesClaim : String(10) not null;
    Status : String(1) not null;
    key InvoiceNo : String(10) not null;
    Plant : String(4) not null;
    Department : String(50) not null;
    ContRecptDate : DateTime;
    UnpackDate : DateTime;
    Currency : String(5) not null;
    CurrentStep : String(2) not null;
    OverallStat : String(20) not null;
    ReqRaiseDate : DateTime;
}
 
entity QPRItem {
    LogisticsCostingRemarks : String(100) not null;
    Commodity : String(100) not null;
    AwbNumber : String(20) not null;
    Uom : String(3) not null;
    WeightEa : Decimal(14, 4) not null;
    InvoiceNew : String(10) not null;
    TotalWeight : Decimal(14, 4) not null;
    Ownership : String(30) not null;
    UnitCostSd : Decimal(16, 3) not null;
    DefectType : String(20) not null;
    OwnershipName : String(50) not null;
    SalesClaimNew : String(10) not null;
    ModelCode : String(40) not null;
    PartialApproval : Boolean not null;
    QualityRemarks : String(100) not null;
    ReplRework : String(20) not null;
    ApprovalFlag : Boolean not null;
    ModelDesc : String(40) not null;
    PartCond : String(20) not null;
    QprNumber : String(25) not null;
    key ItemNo : String(4) not null;
    PackagingCond : String(20) not null;
    ModelFamily : String(20) not null;
    NatureDefect : String(20) not null;
    ModelGroup : String(5) not null;
    CaseNumber : String(20) not null;
    HuNumber : String(50) not null;
    ClaimQty : Decimal(13, 3) not null;
    ApprvdQty : Decimal(13, 3) not null;
    DispatchQty : Decimal(13, 3) not null;
    AcknldgQty : Decimal(13, 3) not null;
    UnitCost : Decimal(16, 3) not null;
    DispatchDate : DateTime;
}
 
entity QPRDocument {
    Filename : String(100) not null;
    key QprNumber : String(25) not null;
    key ItemNum : String(4) not null;
    key DocumentId : String(4) not null;
    FileType : String(4) not null;
    Value : LargeBinary not null;
    Mimetype : String(100) not null;
    Comments : String(500) not null;
}
 
entity QPRApproval {
    key QprNumber : String(25) not null;
    FromStep : String(2) not null;
    ToStep : String(2) not null;
    Status : String(15) not null;
    CreatedDate : DateTime;
    CreatedTime : Time;
    CreatedBy : String(132) not null;
    Remarks : String(100) not null;
}
 
entity PackCondtion {
    key PackagingCond : String(20) not null;
}
 
entity PartCondition {
    key PartCond : String(20) not null;
}
 
entity DefectNature {
    key NatureDefect : String(20) not null;
}
 
entity DefectCondition {
    key DefectStatus : String(50) not null;
}
 
entity Role_QPRNumber {
    key QprNumber : String(25) not null;
    ModeOfTrnsprt : String(20) not null;
    AssemblerId : String(10) not null;
    InvoiceNo : String(10) not null;
    Step : String(2) not null;
    key SalesOrder : String(10) not null;
    AssemblerName : String(35) not null;
    TotalFrtCost : Decimal(16, 3) not null;
    Mail : String(241) not null;
    TotalMatCost : Decimal(16, 3) not null;
    Currency : String(5) not null;
}
 
entity QPRApprvHeaderItem {
    Approval1 : String(241) not null;
    LogCostUpdBy : String(241);
    AwbNumber : String(20) not null;
    LogCostUpdDt : DateTime not null;
    FinanceRem : String(200) not null;
    QualityHeadRemarks : String(200) not null;
    Approval2 : String(241) not null;
    Commodity : String(100) not null;
    FinUpdDate : DateTime;
    Approval3 : String(241) not null;
    FinUpdBy : String(241) not null;
    LogisticsCostingRemarks : String(100) not null;
    Approval4 : String(241) not null;
    SparesRem : String(200) not null;
    Uom : String(3) not null;
    Approval5 : String(241) not null;
    SparesUpdDt : DateTime;
    WeightEa : Decimal(14, 4) not null;
    InvoiceNew : String(10) not null;
    SparesUpdBy : String(241) not null;
    ProjectPartsRem : String(200) not null;
    TotalMatCostRe : Decimal(16, 3) not null;
    DateApproved1 : DateTime;
    ProjectPartsUpdDt : DateTime;
    Ownership : String(30) not null;
    ProjectPartsUpdBy : String(241) not null;
    DateApproved2 : DateTime;
    DcdShipmentRem : String(200) not null;
    DcdShipUpdDt : DateTime;
    TotalMatCostAs : Decimal(16, 3) not null;
    DateApproved3 : DateTime;
    DcdShipmentUpdBy : String(241) not null;
    AcknowledgedBy : String(241) not null;
    OwnershipName : String(50) not null;
    AcknowledgedDt : DateTime;
    DateApproved4 : DateTime;
    AcknowledgedRem : String(200) not null;
    TotalFrtCostRe : Decimal(16, 3) not null;
    Country : String(50) not null;
    QprAcceptRem : String(200) not null;
    CkdQualityRem : String(200) not null;
    DateApproved5 : DateTime;
    TotalFrtCostAs : Decimal(16, 3) not null;
    SalesClaimNew : String(10) not null;
    TotalWeight : Decimal(14, 4) not null;
    CreatedBy : String(241) not null;
    UnitCostSd : Decimal(16, 3) not null;
    Mail : String(241) not null;
    CurrencySd : String(5) not null;
    ModeOfTrnsprt : String(20) not null;
    UpdCaseNumber : String(20) not null;
    ReplRework : String(20) not null;
    CountryCode : String(3) not null;
    QualityRemarks : String(100) not null;
    ItemNo : String(4) not null;
    Plant : String(4) not null;
    DispatchPlant : String(4) not null;
    SalesClaim : String(10) not null;
    AssemblerId : String(10) not null;
    ProjectComments : String(100) not null;
    key QprNumber : String(25) not null;
    UnitCost : Decimal(16, 3) not null;
    ApprovalFlag : Boolean not null;
    DefectType : String(20) not null;
    ModelFamily : String(20) not null;
    ModelGroup : String(1) not null;
    PartialApproval : Boolean not null;
    CaseNumber : String(20) not null;
    DispatchDate : DateTime;
    HuNumber : String(50) not null;
    Currency : String(5) not null;
    ModelCode : String(40) not null;
    ModelDesc : String(40) not null;
    ClaimQty : Decimal(13, 3) not null;
    ApprvdQty : Decimal(13, 3) not null;
    CurrentStep : String(2) not null;
    DispatchQty : Decimal(13, 3) not null;
    AcknldgQty : Decimal(13, 3) not null;
    OverallStat : String(20) not null;
    PartCond : String(20) not null;
    PackagingCond : String(20) not null;
    NatureDefect : String(20) not null;
    Remarks : String(100) not null;
    InvoiceNo : String(10) not null;
    ContRecptDate : DateTime;
    UnpackDate : DateTime;
    AssemblerName : String(35) not null;
    Department : String(50) not null;
    ReqRaiseDate : DateTime;
}
 
entity SalesInvoiceSet {
    key Mail : String(241) not null;
    SalesOrder : String(10) not null;
    InvoiceNo : String(10) not null;
}
 
entity HeaderItemSet {
    LogisticsCostingRemarks : String(100) not null;
    AwbNumber : String(20) not null;
    ApprovalFlag : Boolean not null;
    TotalFrtCost : Decimal(16, 3) not null;
    CurrencySd : String(5) not null;
    TotalMatCost : Decimal(16, 3) not null;
    InvoiceNew : String(10) not null;
    Ownership : String(30) not null;
    OwnershipName : String(50) not null;
    SalesClaim : String(10) not null;
    SalesClaimNew : String(10) not null;
    Commodity : String(100) not null;
    CreatedBy : String(241) not null;
    ModeOfTrnsprt : String(20) not null;
    PartialApproval : Boolean not null;
    PartCond : String(40) not null;
    ReplRework : String(20) not null;
    AssemblerId : String(10) not null;
    PackagingCond : String(40) not null;
    AssemblerName : String(35) not null;
    NatureDefect : String(40) not null;
    Country : String(50) not null;
    QualityRemarks : String(100) not null;
    CountryCode : String(3) not null;
    key Mail : String(241) not null;
    ModelCode : String(40) not null;
    DispatchPlant : String(4) not null;
    ModelDesc : String(40) not null;
    ProjectComments : String(100) not null;
    QprNumber : String(25) not null;
    Quantity : Decimal(13, 3) not null;
    Remarks : String(100) not null;
    InvoiceNo : String(10) not null;
    Plant : String(4) not null;
    Department : String(50) not null;
    ContRecptDate : DateTime;
    UnpackDate : DateTime;
    Currency : String(5) not null;
    CurrentStep : String(2) not null;
    OverallStat : String(20) not null;
    ReqRaiseDate : DateTime;
    Status : String(1) not null;
    ItemNo : String(4) not null;
    ModelFamily : String(20) not null;
    ModelGroup : String(5) not null;
    CaseNumber : String(20) not null;
    HuNumber : String(50) not null;
    DefectType : String(20) not null;
    ClaimQty : Decimal(13, 3) not null;
    ApprvdQty : Decimal(13, 3) not null;
    DispatchQty : Decimal(13, 3) not null;
    AcknldgQty : Decimal(13, 3) not null;
    Uom : String(3) not null;
    UnitCost : Decimal(16, 3) not null;
    WeightEa : Decimal(13, 3) not null;
    DispatchDate : DateTime;
}
 
entity QPRHeaderDraft {
    AssemblerId : String(10) not null;
    CreatedBy : String(241) not null;
    ModeOfTrnsprt : String(20) not null;
    Country : String(50) not null;
    CountryCode : String(3) not null;
    AssemblerName : String(35) not null;
    Mail : String(132) not null;
    key SalesClaim : String(10) not null;
    Status : String(1) not null;
    key InvoiceNo : String(10) not null;
    Plant : String(4) not null;
    Department : String(50) not null;
    ContRecptDate : DateTime;
    UnpackDate : DateTime;
    TotalMatCost : Decimal(16, 3) not null;
    TotalFrtCost : Decimal(16, 3) not null;
    Currency : String(5) not null;
    CurrentStep : String(2) not null;
    OverallStat : String(20) not null;
    ReqRaiseDate : DateTime;
}
 
entity QPRItemDraft {
    Commodity : String(100) not null;
    LogisticsCostingRemarks : String(100) not null;
    WeightEa : Decimal(14, 4) not null;
    InvoiceNew : String(10) not null;
    Ownership : String(30) not null;
    OwnershipName : String(50) not null;
    PartialApproval : Boolean not null;
    SalesClaimNew : String(10) not null;
    UpdCaseNumber : String(20) not null;
    CreatedBy : String(241) not null;
    key InvoiceNo : String(10) not null;
    DefectType : String(20) not null;
    key SalesClaim : String(10) not null;
    ModelCode : String(40) not null;
    QualityRemarks : String(100) not null;
    ReplRework : String(20) not null;
    ApprovalFlag : Boolean not null;
    ModelDesc : String(40) not null;
    PartCond : String(20) not null;
    key ItemNo : String(4) not null;
    PackagingCond : String(20) not null;
    ModelFamily : String(20) not null;
    NatureDefect : String(20) not null;
    ModelGroup : String(5) not null;
    CaseNumber : String(20) not null;
    HuNumber : String(50) not null;
    ClaimQty : Decimal(13, 3) not null;
    ApprvdQty : Decimal(13, 3) not null;
    DispatchQty : Decimal(13, 3) not null;
    AcknldgQty : Decimal(13, 3) not null;
    Uom : String(3) not null;
    UnitCost : Decimal(16, 3) not null;
    DimensBox : String(30) not null;
    AwbNumber : String(10) not null;
    DispatchDate : DateTime;
}
 
entity QPRDocumentDraft {
    key ItemNum : String(4) not null;
    Filename : String(100) not null;
    key InvoiceNo : String(10) not null;
    key SalesClaim : String(10) not null;
    key DocumentId : String(4) not null;
    FileType : String(4) not null;
    Value : LargeBinary not null;
    Mimetype : String(100) not null;
    Comments : String(500) not null;
}
 
entity CommoditySet {
    key Commodity : String(40) not null;
}
 
entity RoleSpecificAssignment {
    key Assembler : String(241) not null;
    key Guid : LargeBinary not null;
    key CreatedBy : String(241) not null;
    key Acceptance : String(241) not null;
    key Quality : String(241) not null;
    key QualityReview : String(241) not null;
    key Project : String(241) not null;
    key FinanceTeam : String(241) not null;
    key ProjectTeam : String(241) not null;
    key LogisticsTeam : String(241) not null;
    key ProjectHead : String(241) not null;
    key LogisticsHead : String(241) not null;
}
 
entity QPRHeaderItemDash {
    Approval1 : String(241) not null;
    LogCostUpdBy : String(241);
    AwbNumber : String(20) not null;
    LogCostUpdDt : DateTime not null;
    FinanceRem : String(200) not null;
    QualityHeadRemarks : String(200) not null;
    Approval2 : String(241) not null;
    CreatedBy : String(241) not null;
    FinUpdDate : DateTime;
    Approval3 : String(241) not null;
    FinUpdBy : String(241) not null;
    LogisticsCostingRemarks : String(100) not null;
    Approval4 : String(241) not null;
    Mail : String(241) not null;
    SparesRem : String(200) not null;
    Approval5 : String(241) not null;
    SparesUpdDt : DateTime;
    Uom : String(3) not null;
    InvoiceNew : String(10) not null;
    SparesUpdBy : String(241) not null;
    ProjectPartsRem : String(200) not null;
    UpdCaseNumber : String(5000) not null;
    DateApproved1 : DateTime;
    ProjectPartsUpdDt : DateTime;
    Ownership : String(30) not null;
    ProjectPartsUpdBy : String(241) not null;
    DateApproved2 : DateTime;
    DcdShipmentRem : String(200) not null;
    DcdShipUpdDt : DateTime;
    UnitCostSd : Decimal(16, 3) not null;
    DateApproved3 : DateTime;
    DcdShipmentUpdBy : String(241) not null;
    AcknowledgedBy : String(241) not null;
    OwnershipName : String(50) not null;
    AcknowledgedDt : DateTime;
    DateApproved4 : DateTime;
    AcknowledgedRem : String(200) not null;
    TotalMatCostRe : Decimal(16, 3) not null;
    DateApproved5 : DateTime;
    QprAcceptRem : String(200) not null;
    CkdQualityRem : String(200) not null;
    key QprNumber : String(25) not null;
    SalesClaimNew : String(10) not null;
    TotalMatCostAs : Decimal(16, 3) not null;
    TotalFrtCostRe : Decimal(16, 3) not null;
    ItemNo : String(4) not null;
    TotalFrtCostAs : Decimal(16, 3) not null;
    CurrencySd : String(5) not null;
    AssemblerId : String(10) not null;
    ModelFamily : String(20) not null;
    ModelGroup : String(1) not null;
    CaseNumber : String(20) not null;
    HuNumber : String(50) not null;
    ModelCode : String(40) not null;
    ModelDesc : String(40) not null;
    ClaimQty : Decimal(13, 3) not null;
    ApprvdQty : Decimal(13, 3) not null;
    DispatchQty : Decimal(13, 3) not null;
    AcknldgQty : Decimal(13, 3) not null;
    PartCond : String(40) not null;
    PackagingCond : String(40) not null;
    NatureDefect : String(40) not null;
    Remarks : String(100) not null;
    InvoiceNo : String(10) not null;
    SalesClaim : String(10) not null;
    ContRecptDate : DateTime not null;
    UnpackDate : DateTime not null;
    AssemblerName : String(35) not null;
    CountryCode : String(3) not null;
    Country : String(50) not null;
    Department : String(50) not null;
    ReqRaiseDate : DateTime not null;
    ApprovalFlag : Boolean not null;
    Plant : String(4) not null;
    ReplRework : String(20) not null;
    DefectType : String(20) not null;
    PartialApproval : Boolean not null;
    UnitCost : Decimal(16, 3) not null;
    WeightEa : Decimal(13, 3) not null;
    DispatchDate : DateTime not null;
    Currency : String(5) not null;
    ModeOfTrnsprt : String(20) not null;
    CurrentStep : String(2) not null;
    OverallStat : String(20) not null;
    QualityRemarks : String(100) not null;
    TotalWeight : Decimal(13, 3) not null;
    DispatchPlant : String(4) not null;
    ProjectComments : String(100) not null;
    Commodity : String(100) not null;
}
 
entity CaseDimension {
    key QprNumber : String(25) not null;
    UnitOfMeasure : String(3) not null;
    key NewCaseNumber : String(20) not null;
    Length : Decimal(13, 3) not null;
    Breadth : Decimal(13, 3) not null;
    Height : Decimal(13, 3) not null;
    GrossWeight : Decimal(14, 4) not null;
    DimensBox : String(30) not null;
}
 
entity Department {
    key DeptId : String(50) not null;
}
 

entity RoleAssignment {
    key MailAddress : String(241);
    key NewRole     : String(100);

    OldRole         : String(100);
    CreatedBy       : String(241);
}