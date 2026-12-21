/* Section definitions are Roberti-specific; renderers are reusable CivicUI. */
globalThis.RobertiSections={
 navigation:[['home','Home','house'],['parcels','All properties','map-trifold'],['sales','Sales & escrow','chart-bar'],['tenancy','Tenants & buyers','users'],['maintenance','Maintenance','wrench'],['documents','Documents','file-text'],['diary','Diary','calendar-blank'],['reports','Reports','chart-bar']],
 secondary:[['admin','Administration','gear-six']],
 catalogue:[['work','My work'],['assignments','Assignments'],['agent-portal','Agent Portal']],
 toolCatalogue(session) {
  return this.catalogue.filter(([id])=>id!=='agent-portal'||RobertiAgentPortal.canView(session));
 },
 recordTabs:[['overview','Overview'],['sales','Sales & escrow'],['tenancy','People'],['documents','Documents']],
 moreTabs:[['diary','Diary'],['maintenance','Maintenance'],['related','Related parcels'],['history','Change history']],
 propertyNavigation:[['overview','Overview','house'],['diary','Diary','calendar-blank'],['documents','Documents','file-text'],['maintenance','Maintenance','wrench'],['sales','Sales & escrow','chart-bar'],['tenancy','Tenants & buyers','users'],['related','Related parcels','map-trifold'],['history','Change history','calendar-blank']],
 parcelColumns:[{key:'address',type:'text'},{key:'parcel',type:'text'},{key:'city',type:'text'},{key:'status',type:'text'}],
 propertyGroups:[
  {id:'notes',label:'Record notes',fields:['Notes']},
  {id:'address',label:'Address & property type',fields:['Street Number','Street Name','City','Zipcode','Unit','Residence','Units']},
  {id:'building',label:'Building & condition',fields:['Stories','Bedrooms','bathrooms','Car garage','Car port','Area','Boarded','Date Inspected','Condition','vacant','Contractor']},
  {id:'valuation',label:'Valuation',fields:['Appraised Value','Calculated Value','valueinUse','acquisition price']},
  {id:'sales',label:'Sales milestones',fields:['Record Status','offers made date','purchaseSale Date','ctc scheduled','ctc approved','escrow open','escrow pending close','escrow close','escrow company']},
  {id:'repairs',label:'Repair dates',fields:['repair start','repair end']},
 ],
 fieldLabels:{'Street Number':'Street number','Street Name':'Street name','Date Inspected':'Date inspected','Appraised Value':'Appraised value','Calculated Value':'Calculated value','Record Status':'Record status','Zipcode':'ZIP code','Residence':'Property type','Units':'Number of units','bathrooms':'Bathrooms','Car garage':'Garage spaces','Car port':'Carport spaces','vacant':'Vacant','valueinUse':'Value in use','acquisition price':'Acquisition price','escrow open':'Escrow opened','escrow pending close':'Expected escrow close','escrow close':'Escrow closed','escrow company':'Escrow company','offers made date':'Offer date','purchaseSale Date':'Purchase or sale date','ctc scheduled':'CTC scheduled','ctc approved':'CTC approved','repair start':'Repair start','repair end':'Repair end','Diary Date':'Entry date','Agent Name':'Agent','buyer':'Selected buyer','numberOfTenants':'Household size','priority':'Priority','housing entity name':'Housing entity','document creation date':'Document date','requestDescription':'Work description','date Complete Inspection':'Inspection completed','dateServiceStartDate':'Service start','dateServiceAnticipated':'Expected service date','commentsSpecificsDeficincies':'Comments and deficiencies'},
 relatedForms:{tenancy:[['Name & contact',['First Name','Last Name','Full Name','Phone Number','Email']],['Eligibility & buyer selection',['Eligibility','priority','buyer','housing entity name']],['Household',['numberOfTenants']]],diary:[['Diary entry',['Diary Date','Diary Entry']]],documents:[['Document details',['Description','Media Type','document creation date']]],households:[['Household member',['First Name','Last Name']]],maintenance:[['Work request',['Maintenance request','requestDescription']],['Service dates',['dateServiceApproved','dateServiceStartDate','dateServiceAnticipated','date Complete Inspection']]]}
};
