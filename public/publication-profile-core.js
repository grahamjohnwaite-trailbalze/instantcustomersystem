(function(root){
'use strict';

// Publication Profile Registry v1
// The Factory and Master Subject Bank consume these settings. Publication-specific
// operating behaviour belongs here, not in scattered UI/runtime conditionals.
const PROFILES={
 SPOTLIGHT:{
  key:'SPOTLIGHT',label:'Spotlight',matches:[/spotlight/i],targetCount:30,batchSize:10,newsletterArticleMin:10,newsletterArticleMax:12,newsletterArticleDefault:11,newsletterObjectives:['AUDIENCE','PARTNERS'],newsletterLanes:['ANCHOR','MONEY','PROPERTY','TRANSPORT','FAMILY','HEALTH','FOOD_LEISURE','COMMUNITY','EXPERT_PARTNER','ENGAGEMENT'],assembly:{requiredLanes:['ANCHOR','MONEY','PROPERTY','TRANSPORT','FAMILY','HEALTH','FOOD_LEISURE','COMMUNITY'],optionalLanes:['EXPERT_PARTNER','ENGAGEMENT'],weights:{quality:.35,audience:.4,commercial:.25},minimumAudience:6,minimumCommercial:5.5,componentTarget:{min:12,max:18},laneRules:[['MONEY','mortgage|money|cost|bill|price|budget|energy|saving'],['PROPERTY','rent|house|property|buyer|seller|landlord|tenant'],['TRANSPORT','road|traffic|parking|bus|train|transport|cycle'],['FAMILY','school|child|family|parent|nursery|teen'],['HEALTH','health|dent|physio|doctor|nhs|wellbeing'],['FOOD_LEISURE','food|restaurant|pub|cafe|coffee|meal|burger|event|weekend|theatre|festival|attraction'],['COMMUNITY','community|charity|volunteer|local people|neighbour'],['EXPERT_PARTNER','expert|advice|guide|how to|explainer'],['ENGAGEMENT','vote|poll|best|worth|would you|should we']],fallbackLane:'ANCHOR'},
  subjectPrefixes:[],acceptedCategories:[],balanceStrategy:'SPOTLIGHT',replacementFallback:'SAME_LANE',
  profileRepair:false,profileDescription:'Broad local life, audience variety and partner-lane diversity.',
  evidencePolicy:'Mixed official, first-party and reliable local/specialist evidence.',localisation:'Strong local proof where the reader promise is local.',risk:'STANDARD'
 },
 TASTE_TRAIL:{
  key:'TASTE_TRAIL',label:'Taste Trail',matches:[/taste trail/i],targetCount:30,batchSize:10,newsletterArticleMin:6,newsletterArticleMax:8,newsletterArticleDefault:7,newsletterObjectives:['AUDIENCE','FEATURE_PARTNERS'],newsletterLanes:['ANCHOR','VALUE','OCCASION','SPECIFIC_FOOD','DIET_FAMILY','DRINKS','LOCAL_DISCOVERY'],assembly:{requiredLanes:['ANCHOR','VALUE','OCCASION','SPECIFIC_FOOD','DIET_FAMILY','DRINKS','LOCAL_DISCOVERY'],optionalLanes:['BREAKFAST','TAKEAWAY'],weights:{quality:.3,audience:.4,commercial:.3},minimumAudience:6,minimumCommercial:6,componentTarget:{min:10,max:16},laneRules:[['VALUE','budget|value|bill|fees|cheaper|cheap|less than|tighter budget'],['OCCASION','date night|birthday|special occasion|afternoon tea'],['BREAKFAST','breakfast|brunch|full english'],['TAKEAWAY','takeaway|delivery|collection'],['DRINKS','pub|drinks|coffee|cafe'],['DIET_FAMILY','vegetarian|vegan|gluten|famil|group|diets'],['SPECIFIC_FOOD','burger|curry|fish and chip|dessert|roast|pizza|steak'],['LOCAL_DISCOVERY','market|producer|outside|outdoor|hidden gem|independent']],fallbackLane:'ANCHOR'},
  subjectPrefixes:['FOOD-'],acceptedCategories:['Restaurant Reviews','Food & Dining','New in Town'],balanceStrategy:'STANDARD',replacementFallback:'PROFILE',
  profileRepair:true,profileDescription:'Food, drink, value and local discovery.',
  evidencePolicy:'Prioritise current venue pages, menus, prices, booking information and reliable local/specialist evidence.',localisation:'Named local venues, prices, menus and practical examples.',risk:'STANDARD'
 },
 PET_INSIDER:{
  key:'PET_INSIDER',label:'Pet Insider',matches:[/pet insider/i,/local pet/i],targetCount:30,batchSize:10,newsletterArticleMin:6,newsletterArticleMax:8,newsletterArticleDefault:7,
  assembly:{requiredLanes:['ANCHOR','HEALTH','BEHAVIOUR','COST','SERVICES','PLACES','OWNERSHIP'],optionalLanes:['PRODUCTS'],weights:{quality:.35,audience:.4,commercial:.25},minimumAudience:6,minimumCommercial:5.5,componentTarget:{min:10,max:16},laneRules:[['HEALTH','vet|health|illness|dental|vaccin|parasite|weight'],['BEHAVIOUR','behaviour|training|bark|recall|anxiety'],['COST','cost|price|insurance|bill|budget'],['SERVICES','groom|walker|sitter|boarding|trainer|service'],['PLACES','park|walk|beach|cafe|pub|day out'],['OWNERSHIP','owner|puppy|kitten|adopt|rescue|care'],['PRODUCTS','food|toy|bed|product|gear']],fallbackLane:'ANCHOR'},
  subjectPrefixes:['PET-'],acceptedCategories:['Pets & Animals','Health & Wellness','Things To Do','Outdoors','Shopping & Products','Guides & How-To','Business'],balanceStrategy:'STANDARD',replacementFallback:'PROFILE',
  profileRepair:true,profileDescription:'Pet health, behaviour, costs, services, local places and ownership questions.',
  evidencePolicy:'Prioritise vets, recognised animal charities, official guidance and current local pet businesses.',localisation:'Named local services and places where relevant; national welfare rules remain portable.',risk:'ELEVATED'
 },
 DESTINATION:{
  key:'DESTINATION',label:'Destination',matches:[/spotlight\s*destinations?/i,/destination spotlight/i],targetCount:30,batchSize:10,newsletterArticleMin:6,newsletterArticleMax:8,newsletterArticleDefault:7,
  assembly:{requiredLanes:['ANCHOR','STAY','EAT_DRINK','THINGS_TO_DO','VALUE','GETTING_AROUND','LOCAL_DISCOVERY'],optionalLanes:['EVENTS'],weights:{quality:.35,audience:.4,commercial:.25},minimumAudience:6,minimumCommercial:5.5,componentTarget:{min:10,max:16},laneRules:[['STAY','hotel|stay|accommodation|b&b|resort'],['EAT_DRINK','restaurant|food|pub|bar|cafe|coffee'],['THINGS_TO_DO','attraction|things to do|museum|beach|walk|visit'],['VALUE','value|budget|cheap|cost|price|free'],['GETTING_AROUND','parking|train|bus|transport|drive|airport'],['LOCAL_DISCOVERY','hidden|local|market|neighbourhood|independent'],['EVENTS','event|festival|concert|show']],fallbackLane:'ANCHOR'},
  subjectPrefixes:['DEST-','HOTEL-','FOOD-'],acceptedCategories:['Travel & Holidays','Restaurant Reviews','Food & Dining','Events','Things To Do','Outdoors','Shopping & Products','History & Nostalgia','Entertainment','Deals & Offers'],balanceStrategy:'STANDARD',replacementFallback:'PROFILE',
  profileRepair:true,profileDescription:'Stay, eat, move around and experience the destination.',
  evidencePolicy:'Prioritise official attraction/transport/venue sources plus reliable destination specialists.',localisation:'Exact destination-specific logistics, venues, prices and current conditions.',risk:'STANDARD'
 },
 BUSINESS_PULSE:{
  key:'BUSINESS_PULSE',label:'Business Pulse',matches:[/business pulse/i],targetCount:30,batchSize:10,newsletterArticleMin:6,newsletterArticleMax:8,newsletterArticleDefault:7,
  assembly:{requiredLanes:['ANCHOR','GROWTH','MONEY','PEOPLE','OPERATIONS','MARKETING','LOCAL_BUSINESS'],optionalLanes:['TECH'],weights:{quality:.35,audience:.35,commercial:.3},minimumAudience:5.5,minimumCommercial:6,componentTarget:{min:10,max:16},laneRules:[['GROWTH','grow|sales|revenue|customer|scale|cash flow'],['MONEY','cash|finance|tax|cost|profit|funding'],['PEOPLE','staff|hire|employee|team|recruit'],['OPERATIONS','process|productivity|system|compliance|operations'],['MARKETING','marketing|social|seo|advertising|lead'],['LOCAL_BUSINESS','local business|cambridgeshire|peterborough|norfolk|network'],['TECH','ai|software|technology|digital|cyber']],fallbackLane:'ANCHOR'},
  subjectPrefixes:['BIZ-'],acceptedCategories:['Business','Money & Finance','Technology & Digital Life','Jobs & Careers','Property','Guides & How-To','People & Profiles','Council & Politics'],balanceStrategy:'STANDARD',replacementFallback:'PROFILE',
  profileRepair:true,profileDescription:'Practical small-business decisions, growth, operations, people and money.',
  evidencePolicy:'Prioritise official business guidance, primary providers and credible specialist evidence.',localisation:'Use local business conditions/examples where the promise is local.',risk:'STANDARD'
 },
 HOME_SELLER:{
  key:'HOME_SELLER',label:'Home Seller Insider',matches:[/home seller/i,/seller insider/i],targetCount:30,batchSize:10,newsletterArticleMin:6,newsletterArticleMax:8,newsletterArticleDefault:7,
  assembly:{requiredLanes:['ANCHOR','PRICE','PREPARE','AGENT','LEGAL','MOVING','LOCAL_MARKET'],optionalLanes:['FINANCE'],weights:{quality:.35,audience:.4,commercial:.25},minimumAudience:5.5,minimumCommercial:6,componentTarget:{min:10,max:16},laneRules:[['PRICE','price|valuation|asking|offer'],['PREPARE','prepare|staging|repair|decorate|garden'],['AGENT','estate agent|agent|listing|viewing'],['LEGAL','conveyanc|solicitor|survey|contract'],['MOVING','move|moving|chain|completion'],['LOCAL_MARKET','local market|sold|area|postcode'],['FINANCE','mortgage|finance|cost|fee']],fallbackLane:'ANCHOR'},
  subjectPrefixes:['PROP-','HOME-'],acceptedCategories:['Property','Money & Finance','Home & Garden','Guides & How-To','Business'],balanceStrategy:'STANDARD',replacementFallback:'PROFILE',
  profileRepair:true,profileDescription:'Selling, preparing, pricing and moving home.',
  evidencePolicy:'Prioritise official property guidance, current market evidence and qualified first-party specialists.',localisation:'Local market proof for prices/market conditions; national process guidance may remain portable.',risk:'ELEVATED'
 },
 RENTAL_INSIDER:{
  key:'RENTAL_INSIDER',label:'Rental Insider',matches:[/rental insider/i,/renter insider/i],targetCount:30,batchSize:10,newsletterArticleMin:6,newsletterArticleMax:8,newsletterArticleDefault:7,
  assembly:{requiredLanes:['ANCHOR','RENTS_COSTS','RIGHTS_RULES','FINDING_HOME','PETS_FAMILY','LANDLORD_SERVICE','LOCAL_MARKET'],optionalLanes:['MOVING'],weights:{quality:.35,audience:.4,commercial:.25},minimumAudience:5.5,minimumCommercial:5.5,componentTarget:{min:10,max:16},laneRules:[['RENTS_COSTS','rent|deposit|cost|bill|afford'],['RIGHTS_RULES','right|law|notice|tenancy|section|rule'],['FINDING_HOME','find|viewing|application|reference'],['PETS_FAMILY','pet|child|family|school'],['LANDLORD_SERVICE','landlord|agent|repair|maintenance'],['LOCAL_MARKET','local market|supply|area|postcode'],['MOVING','move|moving|checkout|inventory']],fallbackLane:'ANCHOR'},
  subjectPrefixes:['RENT-'],acceptedCategories:['Property','Money & Finance','Home & Garden','Guides & How-To','Pets & Animals','Business'],balanceStrategy:'STANDARD',replacementFallback:'PROFILE',
  profileRepair:true,profileDescription:'Renting, tenancy decisions, costs, rights and practical landlord/tenant questions.',
  evidencePolicy:'Prioritise legislation, government guidance, ombudsman/regulator sources and qualified specialists.',localisation:'Use local rents/supply where relevant; legal rules follow the correct jurisdiction.',risk:'HIGH'
 },
 PROPERTY_INVESTOR:{
  key:'PROPERTY_INVESTOR',label:'Property Investor Insider',matches:[/property investor/i],targetCount:30,batchSize:10,newsletterArticleMin:6,newsletterArticleMax:8,newsletterArticleDefault:7,
  assembly:{requiredLanes:['ANCHOR','DEAL','FINANCE','YIELD_RENT','TAX_RULES','OPERATIONS','LOCAL_MARKET'],optionalLanes:['EXIT'],weights:{quality:.35,audience:.35,commercial:.3},minimumAudience:5.5,minimumCommercial:6,componentTarget:{min:10,max:16},laneRules:[['DEAL','deal|buy|auction|opportunity'],['FINANCE','mortgage|loan|finance|rate|deposit'],['YIELD_RENT','yield|rent|cashflow|return'],['TAX_RULES','tax|hmrc|stamp|regulation|licence'],['OPERATIONS','tenant|maintenance|management|void'],['LOCAL_MARKET','local market|area|postcode|price'],['EXIT','sell|exit|capital gain']],fallbackLane:'ANCHOR'},
  subjectPrefixes:['PROP-','RENT-','MONEY-'],acceptedCategories:['Property','Money & Finance','Business','Home & Garden','Council & Politics'],balanceStrategy:'STANDARD',replacementFallback:'PROFILE',
  profileRepair:true,profileDescription:'Property investment, finance, rental economics and operating decisions.',
  evidencePolicy:'Prioritise government, HMRC, regulator, lender and current market sources.',localisation:'Local market evidence for yields/prices/rents; correct jurisdiction for tax/legal claims.',risk:'HIGH'
 },
 SMART_MONEY:{
  key:'SMART_MONEY',label:'Smart Money',matches:[/smart money/i],targetCount:30,batchSize:10,newsletterArticleMin:6,newsletterArticleMax:8,newsletterArticleDefault:7,
  assembly:{requiredLanes:['ANCHOR','BILLS','SAVING','BORROWING','HOUSING','TAX_BENEFITS','DECISIONS'],optionalLanes:['SCAMS'],weights:{quality:.4,audience:.45,commercial:.15},minimumAudience:6,minimumCommercial:4,componentTarget:{min:10,max:16},laneRules:[['BILLS','bill|energy|insurance|subscription|cost'],['SAVING','save|saving|interest|cash|isa'],['BORROWING','loan|credit|debt|card|borrow'],['HOUSING','mortgage|rent|house|property'],['TAX_BENEFITS','tax|hmrc|benefit|allowance|pension'],['DECISIONS','worth|choice|better|compare|should'],['SCAMS','scam|fraud|phishing']],fallbackLane:'ANCHOR'},
  subjectPrefixes:['MONEY-','PROP-MORT-'],acceptedCategories:['Money & Finance'],balanceStrategy:'STANDARD',replacementFallback:'PROFILE',
  profileRepair:true,profileDescription:'Household money, saving, borrowing, bills and financial decisions.',
  evidencePolicy:'Prefer FCA, HMRC, Bank of England, government, regulated firms and primary product sources. No personalised financial advice.',localisation:'Localise only where location changes prices, schemes or availability.',risk:'HIGH'
 },
 SMART_PROPERTY:{
  key:'SMART_PROPERTY',label:'Smart Property',matches:[/smart property/i],targetCount:30,batchSize:10,newsletterArticleMin:6,newsletterArticleMax:8,newsletterArticleDefault:7,
  assembly:{requiredLanes:['ANCHOR','BUYING','SELLING','RENTING','FINANCE','IMPROVING','LOCAL_MARKET'],optionalLanes:['LEGAL'],weights:{quality:.35,audience:.4,commercial:.25},minimumAudience:5.5,minimumCommercial:5.5,componentTarget:{min:10,max:16},laneRules:[['BUYING','buy|buyer|offer|viewing'],['SELLING','sell|seller|asking|listing'],['RENTING','rent|tenant|landlord'],['FINANCE','mortgage|loan|rate|deposit'],['IMPROVING','renovat|improve|extension|repair|energy'],['LOCAL_MARKET','local market|price|area|postcode'],['LEGAL','conveyanc|survey|lease|freehold|legal']],fallbackLane:'ANCHOR'},
  subjectPrefixes:['PROP-','RENT-','HOME-'],acceptedCategories:['Property','Money & Finance','Home & Garden'],balanceStrategy:'STANDARD',replacementFallback:'PROFILE',
  profileRepair:true,profileDescription:'Buying, selling, renting, improving and financing property.',
  evidencePolicy:'Prioritise government, regulator, lender and current property-market sources.',localisation:'Local market proof where relevant; jurisdiction-correct legal/financial rules.',risk:'HIGH'
 }
};


// Component Profile Registry v1
// All publications use the same component engine. Profiles only describe the mix and purpose.
const COMPONENT_PROFILES={
 SPOTLIGHT:{defaultCount:15,slots:[
  ['Opening / Intro','Opening note','Set up this exact local issue with energy and a clear reason to keep reading.',''],
  ['Poll / Reader Question','Big local question','Ask one sharp question people will actually answer or argue about.','Comment / vote'],
  ['Short Local / Human Break','Local human break','Give the issue a short human, funny or recognisable local breather between heavier articles.',''],
  ['Sponsor / Expert Block','Expert answer slot','Create a useful slot where a relevant local expert/authority partner can answer one reader question.','Feature partner'],
  ["What's On / Events",'What is on','Give readers a short, current local thing to do or put in the diary.',''],
  ['By Numbers','By numbers','Turn one useful local number or comparison into a quick, memorable block.',''],
  ['Community / Charity','Community spotlight','Give a local community group, charity or neighbourhood effort a useful reader-facing moment.','Community partner'],
  ['Sponsor / Expert Block','Feature partner slot','Create a commercially useful but reader-first feature-partner opportunity tied to the issue.','Feature partner'],
  ['Roads / Transport / Parking','Getting around','Add one short current roads, parking, bus, rail or transport item where relevant.',''],
  ['Food / Cafe / Pub','Local food or leisure pick','Add a lighter food, pub, cafe or leisure discovery to break up heavier local issues.','Feature partner'],
  ['Low-Cost Local Idea','Low-cost local idea','Give readers one genuinely useful low-cost or free local idea.',''],
  ['Poll / Reader Question','Reader recommendation','Ask for one named local recommendation plus the reason it is worth knowing.','Reply / comment'],
  ['Local Business Recommendation','Local independent discovery','Surface a useful independent local business discovery without turning it into an advert.','Feature partner'],
  ['Short Local / Human Break','Quick local observation','Add a short memorable local-life observation, tip or laugh.',''],
  ['Outro / Next Week Tease','Close and tease','Close naturally, invite one useful response and give a reason to open the next issue.','Reply']
 ]},
 TASTE_TRAIL:{defaultCount:12,slots:[
  ['Opening / Intro','Opening bite','Set up this week as a tempting local food-and-drink discovery rather than a review roundup.',''],
  ['Poll / Reader Question','Reader food vote','Ask one easy local food/drink question readers will want to answer.','Vote / comment'],
  ['Food / Cafe / Pub','Quick venue pick','Give one short venue, dish, drink or outing discovery that complements the main articles.','Feature partner'],
  ['Sponsor / Expert Block','Feature partner slot','Create a reader-first slot for a restaurant, pub, producer or food/drink feature partner.','Feature partner'],
  ['Low-Cost Local Idea','Cheap eat / low-cost idea','Give one genuinely useful lower-cost food or drink idea.',''],
  ['Short Local / Human Break','Food-life break','Add a short recognisable food/drink moment, tip or observation.',''],
  ['Local Business Recommendation','Independent discovery','Surface one independent venue/producer/shop readers may not know.','Feature partner'],
  ['Poll / Reader Question','Where next?','Ask readers what venue, dish or producer should be tried next.','Nominate'],
  ['Sponsor / Expert Block','Offer / partner activation','Create a useful partner-ready activation slot for an offer, tasting, menu or experience.','Feature partner'],
  ['By Numbers','Price / value snapshot','Turn a useful local price or value comparison into a quick block.',''],
  ['Food / Cafe / Pub','One more thing to try','Add one compact extra recommendation that gives the issue pace.',''],
  ['Outro / Next Week Tease','Close the table','End with one specific food/drink question and tease the next discovery.','Reply']
 ]},
 PET_INSIDER:{defaultCount:12,slots:[
  ['Opening / Intro','Owner opening','Set up the issue around a recognisable pet-owner situation.',''],
  ['Poll / Reader Question','Owner question','Ask a practical pet-owner question readers can answer from experience.','Comment'],
  ['Sponsor / Expert Block','Vet / trainer expert slot','Reader-first slot for a qualified pet expert or service partner.','Expert partner'],
  ['Short Local / Human Break','Pet-life moment','Add a warm, funny or recognisable pet-owner break.',''],
  ['Local Business Recommendation','Local pet service','Surface a useful local pet service or place without advert copy.','Feature partner'],
  ['Low-Cost Local Idea','Low-cost pet idea','Give one useful low-cost pet activity, care or enrichment idea.',''],
  ['By Numbers','Pet cost / care number','Make one useful cost, frequency or care number easy to understand.',''],
  ['Poll / Reader Question','Reader recommendation','Ask owners to recommend a local walk, groomer, trainer, sitter or pet-friendly place.','Nominate'],
  ['Sponsor / Expert Block','Partner activation','Create a useful partner-ready slot tied to a real owner need.','Feature partner'],
  ['Short Local / Human Break','Quick owner tip','One short practical pet-owner tip or observation.',''],
  ['Community / Charity','Rescue / community','Give a rescue, charity or pet-community effort a reader-useful moment.','Community partner'],
  ['Outro / Next Week Tease','Owner close','Close warmly with one useful question and next-issue tease.','Reply']
 ]},
 DESTINATION:{defaultCount:12,slots:[
  ['Opening / Intro','Trip opener','Set up the destination issue as a useful outing/trip plan.',''],
  ['Poll / Reader Question','Traveller choice','Ask one easy destination choice readers will answer.','Vote'],
  ['Local Business Recommendation','Local discovery','Surface a useful independent place worth knowing.','Feature partner'],
  ['Sponsor / Expert Block','Stay / experience partner','Reader-first feature slot for a hotel, attraction, tour or experience partner.','Feature partner'],
  ['Low-Cost Local Idea','Free / cheap thing to do','Give one genuinely useful lower-cost destination idea.',''],
  ['Food / Cafe / Pub','Eat / drink quick pick','Add one compact place to eat or drink.','Feature partner'],
  ['By Numbers','Trip cost / timing snapshot','Turn one useful cost, distance or timing comparison into a quick block.',''],
  ['Short Local / Human Break','Travel reality check','Add a short recognisable travel/visitor moment or tip.',''],
  ["What's On / Events",'Current event','Give one timely event or date worth planning around.',''],
  ['Sponsor / Expert Block','Partner activation','Create a useful bookable/claimable partner-ready experience slot.','Feature partner'],
  ['Poll / Reader Question','Reader hidden gem','Ask for a hidden gem or practical visitor tip.','Nominate'],
  ['Outro / Next Week Tease','Trip close','Close with one useful trip question and next issue tease.','Reply']
 ]},
 BUSINESS_PULSE:{defaultCount:12,slots:[
  ['Opening / Intro','Owner opening','Set up the issue around one real small-business pressure or opportunity.',''],
  ['Poll / Reader Question','Owner pulse','Ask one specific question local business owners can answer fast.','Vote'],
  ['Sponsor / Expert Block','Expert partner slot','Reader-first expert slot for accountant, solicitor, marketer, HR, finance or other specialist.','Expert partner'],
  ['By Numbers','Business number','Make one current business number or cost consequence easy to grasp.',''],
  ['Short Local / Human Break','Owner reality','Add a short recognisable business-owner moment or observation.',''],
  ['Local Business Recommendation','Local business discovery','Highlight a useful local B2B service or business example.','Feature partner'],
  ['Low-Cost Local Idea','Low-cost growth idea','Give one specific low-cost business action worth trying.',''],
  ['Poll / Reader Question','Peer recommendation','Ask owners to recommend a useful supplier, tool or local service.','Nominate'],
  ['Sponsor / Expert Block','Commercial partner activation','Create a useful partner-ready workshop, audit, offer or explainer slot.','Feature partner'],
  ['Community / Charity','Business community','Surface a useful network, event or business-community opportunity.','Community partner'],
  ['Short Local / Human Break','One-minute tip','Give one short operational or marketing tip with a clear payoff.',''],
  ['Outro / Next Week Tease','Owner close','Close with one decision question and next-issue tease.','Reply']
 ]},
 HOME_SELLER:{defaultCount:12,slots:[
  ['Opening / Intro','Seller opening','Start from a recognisable home-selling decision or frustration.',''],['Poll / Reader Question','Seller question','Ask one useful seller question.','Vote'],['Sponsor / Expert Block','Estate agent / valuer slot','Reader-first expert slot for a relevant property professional.','Expert partner'],['By Numbers','Seller numbers','Make one price, fee or timing comparison easy to understand.',''],['Short Local / Human Break','Moving-home reality','Short recognisable seller/moving moment.',''],['Local Business Recommendation','Seller service','Surface a useful local seller service.','Feature partner'],['Sponsor / Expert Block','Legal / survey partner','Useful conveyancer, surveyor or legal expert slot.','Expert partner'],['Low-Cost Local Idea','Low-cost prep idea','One low-cost preparation or presentation action.',''],['Poll / Reader Question','Local seller recommendation','Ask for a useful local recommendation.','Nominate'],['Sponsor / Expert Block','Mortgage / finance partner','Reader-first finance partner slot where relevant.','Expert partner'],['Short Local / Human Break','Quick seller tip','One concise seller tip.',''],['Outro / Next Week Tease','Seller close','Close with one seller question and next issue tease.','Reply']
 ]},
 RENTAL_INSIDER:{defaultCount:12,slots:[
  ['Opening / Intro','Renter opening','Start from a recognisable renting problem or decision.',''],['Poll / Reader Question','Renter pulse','Ask one useful renter question.','Vote'],['Sponsor / Expert Block','Lettings / legal expert','Reader-first expert slot for a relevant qualified partner.','Expert partner'],['By Numbers','Renting numbers','Make one rent, deposit, fee or timing comparison easy to grasp.',''],['Short Local / Human Break','Renting reality','Short recognisable renter moment.',''],['Local Business Recommendation','Useful renter service','Surface one useful local service.','Feature partner'],['Sponsor / Expert Block','Moving / utilities partner','Useful partner slot for a real renter need.','Feature partner'],['Low-Cost Local Idea','Save money renting','One lower-cost practical renter action.',''],['Poll / Reader Question','Local renter recommendation','Ask for a useful local renter recommendation.','Nominate'],['Community / Charity','Housing support','Surface a useful community/advice resource when appropriate.','Community partner'],['Short Local / Human Break','Quick renter tip','One concise practical renter tip.',''],['Outro / Next Week Tease','Renter close','Close with one renter question and next issue tease.','Reply']
 ]},
 PROPERTY_INVESTOR:{defaultCount:12,slots:[
  ['Opening / Intro','Investor opening','Set up one real investment decision or pressure.',''],['Poll / Reader Question','Investor pulse','Ask one specific investor question.','Vote'],['Sponsor / Expert Block','Finance expert slot','Reader-first broker/lender/finance partner slot.','Expert partner'],['By Numbers','Deal numbers','Make one yield, rent, finance or cost comparison easy to grasp.',''],['Short Local / Human Break','Landlord reality','Short recognisable investor/landlord moment.',''],['Local Business Recommendation','Investor service','Surface one useful local property service.','Feature partner'],['Sponsor / Expert Block','Tax / legal expert slot','Useful qualified tax/legal partner slot.','Expert partner'],['Low-Cost Local Idea','Operational saving','One practical low-cost operating idea.',''],['Poll / Reader Question','Investor recommendation','Ask for a useful supplier or local-market recommendation.','Nominate'],['Sponsor / Expert Block','Management / maintenance slot','Reader-first operating partner opportunity.','Feature partner'],['Short Local / Human Break','Quick investor check','One concise decision check.',''],['Outro / Next Week Tease','Investor close','Close with one investment question and next issue tease.','Reply']
 ]},
 SMART_MONEY:{defaultCount:12,slots:[
  ['Opening / Intro','Money opening','Start from a normal household money decision, not finance jargon.',''],['Poll / Reader Question','Money pulse','Ask one easy household-money question.','Vote'],['By Numbers','Money by numbers','Make one bill, rate, saving or cost comparison easy to understand.',''],['Sponsor / Expert Block','Regulated expert slot','Reader-first slot for an appropriate regulated/qualified partner; no personalised advice.','Expert partner'],['Short Local / Human Break','Money reality','Short recognisable household-money moment.',''],['Low-Cost Local Idea','Save-a-few-pounds idea','One specific lower-cost action.',''],['Local Business Recommendation','Useful money-related service','Surface a useful service only where editorially appropriate.','Feature partner'],['Poll / Reader Question','Reader money tip','Ask for a safe, non-advisory household saving idea.','Reply'],['Sponsor / Expert Block','Partner explainer','Useful general-information expert explainer slot.','Expert partner'],['By Numbers','Second quick comparison','One more useful numeric snapshot.',''],['Short Local / Human Break','Quick money check','One short practical check.',''],['Outro / Next Week Tease','Money close','Close with one general money question and next issue tease.','Reply']
 ]},
 SMART_PROPERTY:{defaultCount:12,slots:[
  ['Opening / Intro','Property opening','Start from a recognisable buying/selling/renting decision.',''],['Poll / Reader Question','Property pulse','Ask one specific property question.','Vote'],['Sponsor / Expert Block','Property expert slot','Reader-first expert partner slot.','Expert partner'],['By Numbers','Property numbers','Make one price, rate, rent or cost comparison easy to grasp.',''],['Short Local / Human Break','Property reality','Short recognisable property-life moment.',''],['Local Business Recommendation','Local property service','Surface one useful local service.','Feature partner'],['Sponsor / Expert Block','Legal / survey slot','Useful qualified legal/survey partner slot.','Expert partner'],['Low-Cost Local Idea','Low-cost home action','One useful low-cost property/home action.',''],['Poll / Reader Question','Local property recommendation','Ask for one useful local recommendation.','Nominate'],['Sponsor / Expert Block','Finance / improvement slot','Reader-first commercial partner opportunity.','Feature partner'],['Short Local / Human Break','Quick property check','One concise practical check.',''],['Outro / Next Week Tease','Property close','Close with one property question and next issue tease.','Reply']
 ]}
};

const MATCH_ORDER=['TASTE_TRAIL','PET_INSIDER','BUSINESS_PULSE','HOME_SELLER','RENTAL_INSIDER','PROPERTY_INVESTOR','SMART_MONEY','SMART_PROPERTY','DESTINATION','SPOTLIGHT'];
function family(name=''){
 const n=String(name||'');
 for(const key of MATCH_ORDER){if((PROFILES[key].matches||[]).some(rx=>rx.test(n)))return key}
 return 'SPOTLIGHT';
}
function get(nameOrKey=''){
 const raw=String(nameOrKey||'');
 return PROFILES[raw]||PROFILES[family(raw)]||PROFILES.SPOTLIGHT;
}
function subjectAllowed(profileOrName,subject={}){
 const p=typeof profileOrName==='object'?profileOrName:get(profileOrName);
 const id=String(subject.id||subject.master_subject_id||'').toUpperCase();
 const category=String(subject.category||subject.master_category||subject.life_lane||subject.lane||'');
 const prefixes=p.subjectPrefixes||[];
 if(prefixes.length)return prefixes.some(prefix=>id.startsWith(String(prefix).toUpperCase()));
 const categories=p.acceptedCategories||[];
 return !categories.length||categories.includes(category);
}
function targetCount(name=''){return Number(get(name).targetCount||30)}
function replacementReserve(name=''){return Number(get(name).replacementReserve||10)}
function requiredSubjectCapacity(name=''){return targetCount(name)+replacementReserve(name)}
function batchSize(name=''){return Number(get(name).batchSize||10)}
function newsletterArticleRange(name=''){const p=get(name);return {min:Number(p.newsletterArticleMin||6),max:Number(p.newsletterArticleMax||8),defaultCount:Number(p.newsletterArticleDefault||7)}}

function newsletterStrategy(name=''){
 const p=get(name),a=assemblyStrategy(p.key);
 return {objectives:a.objectives,lanes:[...a.requiredLanes,...a.optionalLanes],requiredLanes:a.requiredLanes,optionalLanes:a.optionalLanes,weights:a.weights,minimumAudience:a.minimumAudience,minimumCommercial:a.minimumCommercial,componentTarget:a.componentTarget,range:a.range};
}

function assemblyStrategy(name=''){
 const p=get(name),a=p.assembly||{};
 return {
  requiredLanes:Array.isArray(a.requiredLanes)?a.requiredLanes.slice():(Array.isArray(p.newsletterLanes)?p.newsletterLanes.slice():[]),
  optionalLanes:Array.isArray(a.optionalLanes)?a.optionalLanes.slice():[],
  weights:{quality:Number(a.weights?.quality??.35),audience:Number(a.weights?.audience??.4),commercial:Number(a.weights?.commercial??.25)},
  minimumAudience:Number(a.minimumAudience??6),
  minimumCommercial:Number(a.minimumCommercial??5.5),
  componentTarget:{min:Number(a.componentTarget?.min??10),max:Number(a.componentTarget?.max??16)},
  laneRules:Array.isArray(a.laneRules)?a.laneRules.map(x=>Array.isArray(x)?x.slice():x):[],
  fallbackLane:String(a.fallbackLane||'ANCHOR'),
  objectives:Array.isArray(p.newsletterObjectives)?p.newsletterObjectives.slice():['AUDIENCE','PARTNERS'],
  range:newsletterArticleRange(p.key)
 };
}
function classifyNewsletterLane(name='',title=''){
 const a=assemblyStrategy(name),t=String(title||'').toLowerCase().replace(/[’']/g,"'");
 for(const rule of a.laneRules){const lane=String(rule?.[0]||''),pattern=String(rule?.[1]||'');if(!lane||!pattern)continue;try{if(new RegExp(pattern,'i').test(t))return lane}catch{}}
 return a.fallbackLane;
}

function componentStrategy(name=''){
 const p=get(name),cfg=COMPONENT_PROFILES[p.key]||COMPONENT_PROFILES.SPOTLIGHT;
 const target=p.assembly?.componentTarget||{min:10,max:16};
 const slots=(cfg.slots||[]).map((x,i)=>({index:i+1,type:String(x[0]||'Short Local / Human Break'),title:String(x[1]||`Component ${i+1}`),purpose:String(x[2]||''),cta:String(x[3]||'')}));
 const defaultCount=Math.max(Number(target.min||10),Math.min(Number(cfg.defaultCount||slots.length||10),Number(target.max||16),slots.length));
 return {profileKey:p.key,profileLabel:p.label,min:Number(target.min||10),max:Number(target.max||16),defaultCount,slots:slots.slice(0,Number(target.max||16))};
}

function describe(name=''){return get(name).profileDescription||''}
function replacementFallback(name=''){return get(name).replacementFallback||'SAME_LANE'}
function needsProfileRepair(name=''){return get(name).profileRepair===true}

root.PublicationProfileCore={PROFILES,MATCH_ORDER,family,get,subjectAllowed,targetCount,replacementReserve,requiredSubjectCapacity,batchSize,newsletterArticleRange,newsletterStrategy,assemblyStrategy,classifyNewsletterLane,componentStrategy,describe,replacementFallback,needsProfileRepair};
})(typeof window!=='undefined'?window:globalThis);
