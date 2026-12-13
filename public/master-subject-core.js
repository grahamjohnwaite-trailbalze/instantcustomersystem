(function(root){
'use strict';
const RECURRENCE={ONE_TIME:0,WEEKLY:7,MONTHLY:28,QUARTERLY:84,SEASONAL:120,ANNUAL:330,EVERGREEN:0,CHANGE_TRIGGERED:0};
const PROFILES={
 SPOTLIGHT:{accept:['Local News','Schools & Education','Money & Finance','Community','Guides & How-To','Breaking News','Crime & Safety','Accidents & Traffic','Weather','Restaurant Reviews','Food & Dining','New in Town','Events','Local Sports','Property','Business','Health & Wellness','Things To Do','Arts & Culture','Outdoors','People & Profiles','Pets & Animals','History & Nostalgia','Deals & Offers','Opinion','Announcements','Beauty','Fashion','Travel & Holidays','Motoring & Transport','Relationships','Home & Garden','Family & Parenting','Shopping & Products','Fitness','Entertainment','Books & Reading','Technology & Digital Life','Jobs & Careers','Food at Home / Recipes','Council & Politics']},
 HOME_SELLER:{accept:['Property','Money & Finance','Home & Garden','Guides & How-To','Business']},
 RENTAL_INSIDER:{accept:['Property','Money & Finance','Home & Garden','Guides & How-To','Pets & Animals','Business']},
 PROPERTY_INVESTOR:{accept:['Property','Money & Finance','Business','Home & Garden','Council & Politics']},
 TASTE_TRAIL:{accept:['Restaurant Reviews','Food & Dining','New in Town']},
 PET_INSIDER:{accept:['Pets & Animals','Health & Wellness','Things To Do','Outdoors','Shopping & Products','Guides & How-To','Business']},
 DESTINATION:{accept:['Travel & Holidays','Restaurant Reviews','Food & Dining','Events','Things To Do','Outdoors','Shopping & Products','History & Nostalgia','Entertainment','Deals & Offers','Health & Wellness']},
 BUSINESS_PULSE:{accept:['Business','Money & Finance','Technology & Digital Life','Jobs & Careers','Property','Guides & How-To','People & Profiles','Council & Politics']}
};
function family(name=''){
 if(root.PublicationProfileCore&&PublicationProfileCore.family)return PublicationProfileCore.family(name);
 const n=String(name).toLowerCase();
 if(/rental insider|renter insider/.test(n))return 'RENTAL_INSIDER';
 if(/property investor/.test(n))return 'PROPERTY_INVESTOR';
 if(/home seller|seller insider/.test(n))return 'HOME_SELLER';
 if(/taste trail/.test(n))return 'TASTE_TRAIL';
 if(/pet insider|local pet/.test(n))return 'PET_INSIDER';
 if(/business pulse/.test(n))return 'BUSINESS_PULSE';
 if(/smart money/.test(n))return 'SMART_MONEY';
 if(/smart property/.test(n))return 'SMART_PROPERTY';
 if(/spotlight\s*destinations?|destination spotlight/.test(n))return 'DESTINATION';
 return 'SPOTLIGHT';
}
function publicationProfile(name=''){return root.PublicationProfileCore?PublicationProfileCore.get(name):null}
function place(name=''){
 return String(name).replace(/\b(Spotlight Destinations?|Spotlight|Unfiltered|Newsletter|News|Local Pet Insider|Pet Insider|Taste Trail|Business Pulse|Smart Money|Smart Property News|Home Seller Insider|The Seller Insider|Property Investor Insider|Rental Insider|Renter Insider|Local Health Pulse|Health Pulse|Smile Dentist News)\b/gi,' ').replace(/\s+/g,' ').trim()||String(name).trim();
}
const S=(id,q,category,subcategory,partners,recurrence='EVERGREEN',tags=[])=>({id,q,category,subcategory,partners,recurrence,tags});
const SUBJECTS=[
S('PROP-PRICE-MONTH','What are house prices doing in [LOCATION] this month?','Property','House Prices',['Estate Agent','Mortgage Broker','Surveyor','Conveyancer'],'MONTHLY',['property','prices']),
S('PROP-AREA-VALUE','Which areas around [LOCATION] are gaining or losing value fastest?','Property','House Prices',['Estate Agent','Mortgage Broker','Property Investor'],'QUARTERLY',['property','prices']),
S('PROP-FIRST-BUY-COST','What should a first-time buyer in [LOCATION] budget for beyond the deposit?','Property','First Time Buyer',['Mortgage Broker','Conveyancer','Surveyor','Estate Agent'],'EVERGREEN'),
S('PROP-AGENT-CHOOSE','What should you ask before choosing an estate agent in [LOCATION]?','Property','Estate Agents',['Estate Agent'],'EVERGREEN'),
S('PROP-SURVEY-WALK','Which property defects should make a buyer slow down before committing?','Property','Surveys',['Surveyor','Estate Agent','Conveyancer'],'EVERGREEN'),
S('PROP-CONVEYANCE','What usually slows conveyancing, and what can you prepare before you sell?','Property','Conveyancing',['Conveyancer','Estate Agent'],'EVERGREEN'),
S('PROP-MORT-END','My mortgage deal ends soon: what should I do first?','Money & Finance','Mortgages',['Mortgage Broker','Financial Adviser'],'MONTHLY'),
S('PROP-GREENSPACE','Does living near green space really change what a home is worth?','Property','Valuation',['Estate Agent','Surveyor'],'QUARTERLY'),
S('PROP-PRESENT','Which small home-presentation changes actually influence buyers?','Home & Garden','Selling',['Estate Agent','Home Staging','Trades'],'EVERGREEN'),
S('PROP-MOVE-COST','Which moving costs catch people by surprise?','Property','Moving',['Removals','Conveyancer','Mortgage Broker'],'EVERGREEN'),
S('RENT-PRICE-MONTH','What are rents doing in [LOCATION] this month?','Property','Rentals',['Letting Agent','Property Manager','Landlord Insurance'],'MONTHLY'),
S('RENT-INCREASE','When can a landlord increase rent, and what should both sides check first?','Property','Rentals',['Letting Agent','Property Manager','Solicitor'],'CHANGE_TRIGGERED'),
S('RENT-PETS','What should renters and landlords check before agreeing to a pet?','Pets & Animals','Renting With Pets',['Letting Agent','Pet Expert','Landlord Insurance'],'EVERGREEN'),
S('RENT-INVENTORY','What should you photograph and record before moving into a rental?','Property','Tenancy',['Letting Agent','Property Manager'],'EVERGREEN'),
S('RENT-DEPOSIT','What are the most common deposit disputes and how can they be avoided?','Property','Tenancy',['Letting Agent','Property Manager','Solicitor'],'EVERGREEN'),
S('HOME-WINTER-JOBS','Which small home job becomes much more expensive if left until winter?','Home & Garden','Maintenance',['Builder','Roofer','Heating Engineer','Handyman'],'SEASONAL'),
S('HOME-ENERGY','Which home energy upgrade is worth checking before spending serious money?','Home & Garden','Energy',['Heating Engineer','Insulation','Solar','Mortgage Broker'],'QUARTERLY'),
S('MONEY-BILLS-MONTH','Which household bills are most worth checking again this month?','Money & Finance','Household Bills',['Financial Adviser','Insurance Broker','Utilities'],'MONTHLY'),
S('MONEY-SUBS','Which recurring payments do households most often forget to review?','Money & Finance','Subscriptions',['Financial Adviser'],'QUARTERLY'),
S('MONEY-SAVINGS','Where should someone start when trying to build a realistic emergency fund?','Money & Finance','Savings',['Financial Adviser','Bank'],'EVERGREEN'),
S('MOTOR-5MIN','Which five-minute car checks prevent the most avoidable hassle?','Motoring & Transport','Car Care',['Garage','Tyres','Breakdown Cover'],'QUARTERLY'),
S('MOTOR-MOT','What should you check before putting your car through an MOT?','Motoring & Transport','MOT',['Garage','Tyres'],'ANNUAL'),
S('MOTOR-INSURANCE','What should drivers compare before renewing car insurance?','Motoring & Transport','Insurance',['Insurance Broker','Garage'],'ANNUAL'),
S('FAMILY-SCHOOL-COST','Which school-week costs catch families out most often?','Family & Parenting','School Costs',['Tutor','Uniform Supplier','Family Service'],'ANNUAL'),
S('FAMILY-HOLIDAY','What can a family do around [LOCATION] for a good day out without spending a fortune?','Things To Do','Family Days Out',['Attraction','Restaurant','Hotel'],'QUARTERLY'),
S('HEALTH-DENTAL','What should you check if you cannot find an NHS dentist locally?','Health & Wellness','Dental',['Dentist','Health Clinic'],'CHANGE_TRIGGERED'),
S('HEALTH-PHYSIO','Which aches and pains are worth dealing with before they become a bigger problem?','Health & Wellness','Physio',['Physiotherapist','Gym','Health Clinic'],'EVERGREEN'),
S('PET-FIREWORKS','How should dog owners prepare for fireworks?','Pets & Animals','Dog Behaviour',['Dog Trainer','Vet','Pet Shop'],'SEASONAL'),
S('PET-VET-COST','Which routine pet costs should owners budget for over a year?','Pets & Animals','Pet Costs',['Vet','Pet Insurance','Pet Shop'],'ANNUAL'),
S('PET-TRAINER','What should you ask before choosing a dog trainer?','Pets & Animals','Training',['Dog Trainer'],'EVERGREEN'),
S('PET-GROOMER','What should owners ask before choosing a groomer, walker or sitter?','Pets & Animals','Services',['Dog Groomer','Dog Walker','Pet Sitter'],'EVERGREEN'),
S('FOOD-TOP5','Which five restaurants in [LOCATION] are most worth trying right now?','Restaurant Reviews','Restaurants',['Restaurant','Hospitality Group'],'QUARTERLY'),
S('FOOD-VALUE2','Where can two people eat well in [LOCATION] without the bill becoming a shock?','Food & Dining','Value',['Restaurant','Pub','Cafe'],'MONTHLY'),
S('FOOD-BREAKFAST','Where is breakfast genuinely worth getting up for in [LOCATION]?','Food & Dining','Breakfast',['Cafe','Restaurant'],'QUARTERLY'),
S('FOOD-ROAST','Where should you go for a Sunday roast in [LOCATION]?','Food & Dining','Pubs & Restaurants',['Pub','Restaurant'],'QUARTERLY'),
S('FOOD-TAKEAWAY','Which takeaway in [LOCATION] has the strongest loyal following?','Food & Dining','Takeaways',['Takeaway','Restaurant'],'QUARTERLY'),
S('FOOD-OPENINGS','Which new food and drink openings in [LOCATION] are worth knowing about?','New in Town','Openings',['Restaurant','Pub','Cafe'],'MONTHLY'),
S('HOTEL-BEST','Which hotels in [LOCATION] are best for a first visit?','Travel & Holidays','Hotels',['Hotel','Travel Agent'],'QUARTERLY'),
S('HOTEL-FAMILY','Which hotels around [LOCATION] work best for families?','Travel & Holidays','Hotels',['Hotel','Attraction'],'QUARTERLY'),
S('HOTEL-COUPLES','Where should couples stay in [LOCATION] for a short break?','Travel & Holidays','Hotels',['Hotel','Restaurant'],'QUARTERLY'),
S('DEST-STAY-AREA','Which area of [LOCATION] is best if you do not want to hire a car?','Travel & Holidays','Where To Stay',['Hotel','Travel Agent','Airport Transfer'],'EVERGREEN'),
S('DEST-AIRPORT','What is the easiest way to get from the airport to the main resorts in [LOCATION]?','Travel & Holidays','Airport Transfers',['Airport Transfer','Car Hire','Travel Agent'],'QUARTERLY'),
S('DEST-CARHIRE','Is hiring a car in [LOCATION] actually worth it?','Travel & Holidays','Car Hire',['Car Hire','Travel Agent'],'QUARTERLY'),
S('DEST-BEACH','Which beaches in [LOCATION] are best for different kinds of visitor?','Travel & Holidays','Beaches',['Hotel','Excursion','Restaurant'],'QUARTERLY'),
S('DEST-RAIN','What should you do in [LOCATION] when the weather turns bad?','Things To Do','Rainy Day',['Attraction','Restaurant','Hotel'],'EVERGREEN'),
S('DEST-FIRST','What should a first-time visitor to [LOCATION] know before arriving?','Travel & Holidays','First Visit',['Travel Agent','Hotel','Airport Transfer'],'EVERGREEN'),
S('DEST-COST','What does a realistic week in [LOCATION] cost right now?','Travel & Holidays','Holiday Costs',['Travel Agent','Hotel','Car Hire'],'QUARTERLY'),
S('DEST-EXCURSION','Which excursions from [LOCATION] are actually worth booking?','Things To Do','Excursions',['Excursion','Travel Agent'],'QUARTERLY'),
S('DEST-MARKET','Which markets in [LOCATION] are worth making time for?','Shopping & Products','Markets',['Market','Tour Operator'],'QUARTERLY'),
S('DEST-NIGHT','Where should you go in [LOCATION] after dinner?','Entertainment','Nightlife',['Bar','Restaurant','Hotel'],'QUARTERLY'),
S('DEST-FOOD','Which local dishes should you try in [LOCATION], and where?','Food & Dining','Local Food',['Restaurant','Food Tour','Hotel'],'EVERGREEN'),
S('DEST-MISTAKES','Which first-visit mistakes are easiest to avoid in [LOCATION]?','Travel & Holidays','Travel Tips',['Travel Agent','Hotel'],'EVERGREEN'),
S('LOCAL-WEEKEND20','What can you do around [LOCATION] this weekend for less than £20?','Things To Do','Weekend',['Attraction','Restaurant','Retail'],'WEEKLY'),
S('LOCAL-HIDDEN','Which place around [LOCATION] is better than people expect?','Things To Do','Discovery',['Attraction','Hospitality','Retail'],'MONTHLY'),
S('LOCAL-WALK','Which local walk has a good stop for coffee, lunch or a pint?','Outdoors','Walks',['Cafe','Pub','Outdoor Business'],'MONTHLY'),
S('LOCAL-MARKET','Which market town, suburb or village around [LOCATION] deserves a half-day visit?','Things To Do','Local Discovery',['Retail','Hospitality','Attraction'],'QUARTERLY'),
S('LOCAL-BIZ','Which independent local business solves a problem people do not realise it can solve?','Business','Local Business',['Local Business'],'MONTHLY'),
S('LOCAL-EXPERT','Which local expert question could save readers time, money or a bad decision?','Guides & How-To','Expert Advice',['Professional Services'],'MONTHLY'),
S('LOCAL-COUNCIL','Is the council spending money on something residents will actually notice?','Council & Politics','Council Spending',['Accountant','Business','Community Organisation'],'MONTHLY'),
S('LOCAL-PARKING','Where is parking easiest, cheapest or most misleading around [LOCATION]?','Motoring & Transport','Parking',['Retail','Garage','Business'],'QUARTERLY'),
S('LOCAL-SHOP','When are local shops and markets actually worth choosing over the obvious alternatives?','Shopping & Products','Local Shopping',['Retail','Market'],'QUARTERLY'),
S('LOCAL-HISTORY','Which local fact sounds made up but is actually true?','History & Nostalgia','Local History',['Museum','Tourism','Local Business'],'MONTHLY'),
S('LOCAL-OVERRATED','Which local place divides opinion more than it probably should?','Opinion','Local Debate',['Hospitality','Attraction'],'MONTHLY'),
S('BIZ-AI','Which everyday business tasks are now worth using AI for, and which are not?','Technology & Digital Life','AI',['IT Provider','Consultant','Trainer'],'QUARTERLY'),
S('BIZ-CASH','Which cash-flow warning signs should a small business spot earlier?','Business','Cash Flow',['Accountant','Bookkeeper','Finance'],'EVERGREEN'),
S('BIZ-HIRE','What should a small business check before making its next hire?','Jobs & Careers','Hiring',['Recruiter','HR Consultant'],'EVERGREEN'),
S('BIZ-CYBER','Which simple cyber-security failures cause the most avoidable trouble for small businesses?','Technology & Digital Life','Cyber Security',['IT Provider','Cyber Security'],'QUARTERLY'),
S('BIZ-PREMISES','When is moving business premises worth the disruption and cost?','Business','Premises',['Commercial Agent','Solicitor','Accountant'],'EVERGREEN'),
S('BIZ-MARKETING','Which marketing activity should a local business stop doing if it cannot measure the result?','Business','Marketing',['Marketing Agency','Web Designer'],'QUARTERLY'),
S('PROP-OFFER','When should a buyer offer below asking price, and when can it backfire?','Property','Negotiation',['Estate Agent','Mortgage Broker'],'EVERGREEN'),
S('PROP-CHAIN','What can you do to reduce the chance of a property chain collapsing?','Property','Buying & Selling',['Estate Agent','Conveyancer','Mortgage Broker'],'EVERGREEN'),
S('PROP-LEASE','When does a shortening lease become a problem for a flat owner?','Property','Leasehold',['Conveyancer','Surveyor','Estate Agent'],'EVERGREEN'),
S('PROP-NEWBUILD','What should a buyer check before reserving a new-build home?','Property','New Build',['Estate Agent','Surveyor','Mortgage Broker','Conveyancer'],'EVERGREEN'),
S('PROP-AUCTION','What should you check before buying or selling a property at auction?','Property','Auction',['Auctioneer','Surveyor','Conveyancer'],'EVERGREEN'),
S('PROP-DOWNSIZE','When does downsizing actually save money after all the moving costs?','Property','Downsizing',['Estate Agent','Financial Adviser','Removals'],'EVERGREEN'),
S('PROP-RENOVATE','Which home improvements are most likely to help a sale rather than delay it?','Home & Garden','Selling',['Estate Agent','Builder','Kitchen Company'],'EVERGREEN'),
S('PROP-INSURANCE','What should homeowners check before renewing buildings and contents insurance?','Home & Garden','Insurance',['Insurance Broker','Estate Agent'],'ANNUAL'),
S('PROP-PLANNING','When does a home improvement need planning permission or another approval?','Home & Garden','Planning',['Architect','Planning Consultant','Builder'],'CHANGE_TRIGGERED'),
S('PROP-REMOVALS','What should you ask a removals company before moving day?','Property','Moving',['Removals','Storage'],'EVERGREEN'),
S('PROP-SELL-TIME','How long are homes taking to sell in [LOCATION] right now, and what should sellers read into that?','Property','Selling',['Estate Agent','Property Data'],'MONTHLY'),
S('PROP-SELL-ASKING','How can a seller tell whether an asking price is realistic before the listing goes live?','Property','Selling',['Estate Agent','Surveyor'],'EVERGREEN'),
S('PROP-SELL-FEES','Which selling costs should a homeowner budget for before putting a property on the market?','Property','Selling Costs',['Estate Agent','Conveyancer','Removals'],'EVERGREEN'),
S('PROP-SELL-EPC','What should a seller check about the EPC before marketing a home?','Property','EPC',['EPC Assessor','Estate Agent'],'EVERGREEN'),
S('PROP-SELL-VIEWING','What should a seller fix before the first viewing, and what can usually wait?','Home & Garden','Viewings',['Estate Agent','Trades','Home Staging'],'EVERGREEN'),
S('PROP-SELL-PHOTOS','Which listing-photo mistakes make a home harder to sell before a buyer even books a viewing?','Property','Marketing',['Estate Agent','Property Photographer','Home Staging'],'EVERGREEN'),
S('PROP-SELL-PAPERWORK','Which documents should a seller get ready before an offer is accepted?','Property','Conveyancing',['Conveyancer','Estate Agent'],'EVERGREEN'),
S('PROP-SELL-OFFER','How should a seller compare the highest offer with the buyer most likely to complete?','Property','Offers',['Estate Agent','Mortgage Broker','Conveyancer'],'EVERGREEN'),
S('PROP-SELL-AGENT-CONTRACT','What should a seller check in an estate-agent agreement before signing it?','Property','Estate Agents',['Estate Agent','Solicitor'],'EVERGREEN'),
S('PROP-SELL-PRICE-CUT','When does reducing an asking price help a stale listing, and when can it send the wrong signal?','Property','Pricing',['Estate Agent','Property Data'],'MONTHLY'),
S('PROP-SELL-CHAIN','What can a seller do before listing to reduce avoidable delays later in the property chain?','Property','Chains',['Estate Agent','Conveyancer','Mortgage Broker'],'EVERGREEN'),
S('PROP-SELL-BUYER-READY','Which signs suggest a buyer is genuinely ready to proceed rather than just interested?','Property','Offers',['Estate Agent','Mortgage Broker','Conveyancer'],'EVERGREEN'),
S('RENT-LANDLORD-COST','Which landlord costs are easiest to underestimate?','Property','Landlord Costs',['Letting Agent','Property Manager','Accountant','Insurance Broker'],'ANNUAL'),
S('RENT-MANAGER','What should a landlord ask before choosing a letting agent or property manager?','Property','Property Management',['Letting Agent','Property Manager'],'EVERGREEN'),
S('RENT-VOID','How can a landlord reduce avoidable void periods without rushing the wrong tenant?','Property','Landlord Strategy',['Letting Agent','Property Manager'],'EVERGREEN'),
S('RENT-REPAIR','Who should deal with common rental repairs, and how quickly?','Property','Repairs',['Letting Agent','Property Manager','Trades'],'CHANGE_TRIGGERED'),
S('RENT-CHECKOUT','What should renters and landlords check before the final checkout?','Property','Tenancy',['Letting Agent','Property Manager','Cleaning Service'],'EVERGREEN'),
S('FOOD-LUNCH','Where is lunch in [LOCATION] worth making a special trip for?','Food & Dining','Lunch',['Restaurant','Cafe'],'QUARTERLY'),
S('FOOD-COFFEE','Which coffee shops in [LOCATION] are worth choosing over the obvious chains?','Food & Dining','Coffee',['Cafe','Bakery'],'QUARTERLY'),
S('FOOD-PUB','Which pubs in [LOCATION] are worth travelling across town for?','Food & Dining','Pubs',['Pub','Brewery'],'QUARTERLY'),
S('FOOD-DATE','Where should you go for a date-night meal in [LOCATION]?','Restaurant Reviews','Date Night',['Restaurant','Bar','Hotel'],'QUARTERLY'),
S('FOOD-FAMILY','Which restaurants around [LOCATION] work best for families?','Restaurant Reviews','Family Dining',['Restaurant','Attraction'],'QUARTERLY'),
S('FOOD-VEG','Where are the strongest vegetarian or vegan choices in [LOCATION]?','Food & Dining','Dietary',['Restaurant','Cafe'],'QUARTERLY'),
S('FOOD-AFTERNOON','Where is afternoon tea, cake or a slower afternoon actually worth booking?','Food & Dining','Afternoon Tea',['Hotel','Cafe','Restaurant'],'QUARTERLY'),
S('FOOD-MARKET','Which food markets, halls or local producers around [LOCATION] are worth a visit?','Food & Dining','Markets',['Market','Producer','Retail'],'QUARTERLY'),
S('FOOD-BURGER','Where should you go for a genuinely good burger in [LOCATION]?','Food & Dining','Burgers',['Restaurant','Pub','Takeaway'],'QUARTERLY'),
S('FOOD-FISHCHIPS','Which fish and chip shops around [LOCATION] are worth going out of your way for?','Food & Dining','Fish & Chips',['Takeaway','Restaurant'],'QUARTERLY'),
S('FOOD-CURRY','Where is curry in [LOCATION] worth choosing for flavour, value and consistency?','Food & Dining','Curry',['Restaurant','Takeaway'],'QUARTERLY'),
S('FOOD-PIZZA','Which pizza places in [LOCATION] are worth choosing over the obvious chains?','Food & Dining','Pizza',['Restaurant','Takeaway'],'QUARTERLY'),
S('FOOD-BRUNCH','Where is brunch in [LOCATION] actually worth the wait and the price?','Food & Dining','Brunch',['Cafe','Restaurant'],'QUARTERLY'),
S('FOOD-BAKERY','Which bakeries around [LOCATION] are worth making a special trip for?','Food & Dining','Bakeries',['Bakery','Cafe'],'QUARTERLY'),
S('FOOD-DESSERT','Where should you go in [LOCATION] when the main reason is dessert?','Food & Dining','Desserts',['Dessert Bar','Cafe','Restaurant'],'QUARTERLY'),
S('FOOD-BUDGET','Where can you still get a genuinely good-value meal in [LOCATION] on a tighter budget?','Food & Dining','Budget Meals',['Cafe','Restaurant','Takeaway'],'MONTHLY'),
S('FOOD-SPECIAL','Which restaurants in [LOCATION] are worth saving for a birthday or special occasion?','Restaurant Reviews','Special Occasion',['Restaurant','Hotel'],'QUARTERLY'),
S('FOOD-GROUP','Where works best in [LOCATION] when a group wants different food, budgets or diets?','Food & Dining','Group Dining',['Restaurant','Food Hall','Pub'],'QUARTERLY'),
S('FOOD-OUTDOOR','Where is eating or drinking outside in [LOCATION] actually worth planning around?','Food & Dining','Outdoor Dining',['Pub','Restaurant','Cafe'],'SEASONAL'),
S('FOOD-PUBGARDEN','Which pub gardens around [LOCATION] are worth choosing for the setting as well as the drinks?','Food & Dining','Pub Gardens',['Pub','Brewery'],'SEASONAL'),
S('FOOD-DELIVERY','Which delivery or collection options in [LOCATION] still feel worth the total bill after fees?','Food & Dining','Delivery & Collection',['Takeaway','Restaurant'],'MONTHLY'),
S('FOOD-GLUTENFREE','Where are the strongest gluten-free choices around [LOCATION] without making the meal feel like a compromise?','Food & Dining','Dietary',['Restaurant','Cafe','Bakery'],'QUARTERLY'),
S('FOOD-LOCALPRODUCE','Which local food producers around [LOCATION] are worth buying from directly?','Food & Dining','Local Produce',['Producer','Farm Shop','Market'],'QUARTERLY'),
S('FOOD-DRINKS','Where should you go in [LOCATION] when the drinks matter as much as the food?','Food & Dining','Drinks & Bars',['Bar','Pub','Restaurant'],'QUARTERLY'),
S('FOOD-FULLENGLISH','Where can you get a genuinely good full English breakfast in [LOCATION]?','Food & Dining','Full English',['Cafe','Restaurant','Pub'],'QUARTERLY'),
S('FOOD-LATE','Where can you still get a good meal in [LOCATION] when you are eating later than usual?','Food & Dining','Late Dining',['Restaurant','Takeaway','Pub'],'QUARTERLY'),
S('FOOD-CHEAP-LUNCH','Where can you get a genuinely good lunch in [LOCATION] without spending much?','Food & Dining','Lunch Value',['Cafe','Restaurant','Takeaway'],'MONTHLY'),
S('FOOD-SMALLPLATES','Which places around [LOCATION] are best when you want to share plates and try several dishes?','Food & Dining','Sharing Plates',['Restaurant','Bar'],'QUARTERLY'),
S('FOOD-DELI','Which delis, food shops or farm shops around [LOCATION] are worth making a trip for?','Food & Dining','Food Shops',['Deli','Farm Shop','Producer'],'QUARTERLY'),
S('FOOD-KIDSMENU','Which places around [LOCATION] make eating out with children genuinely easier?','Restaurant Reviews','Family Dining',['Restaurant','Cafe','Pub'],'QUARTERLY'),
S('PET-FOOD','How should owners compare pet food without getting lost in marketing claims?','Pets & Animals','Nutrition',['Vet','Pet Shop','Pet Nutritionist'],'EVERGREEN'),
S('PET-INSURANCE','What should owners compare before renewing pet insurance?','Pets & Animals','Insurance',['Pet Insurance','Vet'],'ANNUAL'),
S('PET-WALK','Which local walks are genuinely good for dogs rather than merely allowing them?','Outdoors','Dog Walks',['Dog Walker','Cafe','Pub'],'QUARTERLY'),
S('PET-HOLIDAY','What should you arrange for your pet before going on holiday?','Pets & Animals','Pet Care',['Pet Sitter','Kennels','Vet'],'ANNUAL'),
S('PET-PUPPY','What should a new puppy owner sort out in the first month?','Pets & Animals','Puppies',['Dog Trainer','Vet','Pet Shop'],'EVERGREEN'),
S('PET-OLDER','Which changes in an older pet are worth asking a vet about sooner?','Pets & Animals','Senior Pets',['Vet','Pet Insurance'],'EVERGREEN'),
S('PET-TRAVEL','What should you check before taking a pet on a long car journey?','Pets & Animals','Travel',['Vet','Pet Shop','Car Accessory'],'QUARTERLY'),
S('PET-GARDEN','Which common garden hazards should pet owners check for?','Pets & Animals','Safety',['Vet','Garden Centre'],'SEASONAL'),
S('PET-DENTAL','How often should owners think about their pet’s teeth and dental care?','Pets & Animals','Dental',['Vet','Pet Shop'],'EVERGREEN'),
S('PET-HEAT','What should pet owners change during hot weather?','Pets & Animals','Hot Weather',['Vet','Dog Trainer','Pet Shop'],'SEASONAL'),
S('DEST-SUNSET','Where are the best sunset spots in [LOCATION]?','Things To Do','Views',['Hotel','Restaurant','Excursion'],'QUARTERLY'),
S('DEST-KIDS','Which activities in [LOCATION] are genuinely good with children?','Things To Do','Family',['Attraction','Hotel','Restaurant'],'QUARTERLY'),
S('DEST-COUPLES','What are the best things for couples to do in [LOCATION]?','Things To Do','Couples',['Hotel','Restaurant','Excursion'],'QUARTERLY'),
S('DEST-BUS','Can you get around [LOCATION] easily without a car?','Travel & Holidays','Transport',['Airport Transfer','Tour Operator','Hotel'],'QUARTERLY'),
S('DEST-DAYTRIP','Which day trips from [LOCATION] are worth giving up a pool or beach day for?','Things To Do','Day Trips',['Excursion','Tour Operator','Hotel'],'QUARTERLY'),
S('DEST-ACCESS','How accessible is [LOCATION] for travellers with limited mobility?','Travel & Holidays','Accessibility',['Hotel','Transfer','Attraction'],'QUARTERLY'),
S('DEST-SHOP','What is actually worth buying in [LOCATION], and what is easy to overpay for?','Shopping & Products','Shopping',['Retail','Market','Tour Operator'],'QUARTERLY'),
S('DEST-SAFE','Which common tourist problems in [LOCATION] are easiest to avoid?','Travel & Holidays','Safety',['Travel Agent','Hotel'],'QUARTERLY'),
S('DEST-ITIN3','How should a first-time visitor spend three days in [LOCATION]?','Travel & Holidays','Itinerary',['Hotel','Restaurant','Excursion'],'QUARTERLY'),
S('DEST-ITIN7','How should you plan a week in [LOCATION] without trying to do too much?','Travel & Holidays','Itinerary',['Hotel','Restaurant','Excursion'],'QUARTERLY'),
S('BIZ-PRICE','How should a small business decide when it is time to raise prices?','Business','Pricing',['Accountant','Business Coach'],'EVERGREEN'),
S('BIZ-DEBT','When is business borrowing useful and when is it masking a bigger problem?','Money & Finance','Business Finance',['Accountant','Commercial Finance'],'EVERGREEN'),
S('BIZ-INSURE','Which business insurance covers are easiest to overlook?','Business','Insurance',['Insurance Broker'],'ANNUAL'),
S('BIZ-LEGAL','Which contracts should a small business review before they cause a dispute?','Business','Legal',['Solicitor','HR Consultant'],'ANNUAL'),
S('BIZ-SITE','What should a local business website make obvious in the first ten seconds?','Business','Website',['Web Designer','Marketing Agency'],'EVERGREEN'),
S('BIZ-CRM','When does a small business actually need a CRM rather than another spreadsheet?','Technology & Digital Life','CRM',['IT Provider','CRM Consultant'],'EVERGREEN'),
S('BIZ-EXIT','What should a business owner put in place years before they want to sell or retire?','Business','Exit Planning',['Accountant','Financial Adviser','Solicitor'],'ANNUAL'),
S('BIZ-NETWORK','Which networking activity is worth keeping if it actually produces referrals?','Business','Networking',['Business Network','Coach'],'QUARTERLY'),

// v1.19.14 reserve-capacity expansion: every production profile must have at least
// targetCount + 10 distinct approved Master Subjects so research failures can be
// replaced without cycling exhausted subjects.
S('HOME-SELL-CURB','Which outside jobs make the biggest difference to a buyer’s first impression?','Home & Garden','Selling',['Estate Agent','Gardener','Trades'],'SEASONAL'),
S('PROP-SELL-PRICE-RESET','When does changing an asking price help a listing, and what should a seller check first?','Property','Pricing',['Estate Agent','Surveyor'],'EVERGREEN'),
S('PROP-SELL-CHAIN-BUYER','Which questions help a seller judge how complicated a buyer’s property chain may be?','Property','Offers',['Estate Agent','Conveyancer'],'EVERGREEN'),
S('HOME-SELL-STORAGE','Which simple decluttering and storage changes help buyers understand a home’s space?','Home & Garden','Selling',['Estate Agent','Home Staging','Storage Service'],'EVERGREEN'),
S('PROP-SELL-OFFER-CONDITIONS','Which conditions attached to an offer should a seller understand before accepting it?','Property','Offers',['Estate Agent','Conveyancer'],'EVERGREEN'),
S('PROP-SELL-FEEDBACK','When should repeated viewing feedback make a seller change the presentation, price or marketing?','Property','Selling',['Estate Agent','Home Staging'],'EVERGREEN'),
S('FOOD-STEAK','Where is steak in [LOCATION] worth paying more for?','Food & Dining','Steak',['Restaurant','Butcher'],'QUARTERLY'),
S('FOOD-SEASIDE','Which places around [LOCATION] are worth choosing for a meal with a view?','Food & Dining','Scenic Dining',['Restaurant','Pub','Cafe'],'QUARTERLY'),
S('FOOD-QUICK','Where can you get a genuinely good meal in [LOCATION] when you only have an hour?','Food & Dining','Quick Meals',['Cafe','Restaurant','Takeaway'],'QUARTERLY'),
S('FOOD-TREAT','Which small food treat in [LOCATION] feels worth the money?','Food & Dining','Treats',['Bakery','Cafe','Producer'],'QUARTERLY'),
S('PET-VACCINES','Which vaccinations and boosters should pet owners keep track of?','Pets & Animals','Preventive Care',['Vet','Pet Insurance'],'ANNUAL'),
S('PET-FLEA-WORM','How should owners keep flea, tick and worm treatment on track without overcomplicating it?','Pets & Animals','Preventive Care',['Vet','Pet Shop'],'QUARTERLY'),
S('PET-WEIGHT','How can an owner tell if a pet is drifting into an unhealthy weight range?','Pets & Animals','Weight',['Vet','Pet Nutritionist'],'EVERGREEN'),
S('PET-ANXIETY','Which signs suggest a dog is anxious rather than simply badly behaved?','Pets & Animals','Behaviour',['Dog Trainer','Vet'],'EVERGREEN'),
S('PET-RECALL','What actually helps improve a dog’s recall outside the home?','Pets & Animals','Training',['Dog Trainer','Dog Walker'],'EVERGREEN'),
S('PET-LEAD','When should a dog be on a lead even if the location allows off-lead walking?','Pets & Animals','Dog Walking',['Dog Trainer','Dog Walker'],'EVERGREEN'),
S('PET-BOARDING','What should you check before booking kennels, boarding or home pet care?','Pets & Animals','Pet Care',['Kennels','Pet Sitter','Vet'],'EVERGREEN'),
S('PET-MICROCHIP','What should owners check about microchip details after moving home or changing phone number?','Pets & Animals','Identification',['Vet','Pet Service'],'EVERGREEN'),
S('PET-NEUTER','What should an owner ask a vet before deciding when to neuter a pet?','Pets & Animals','Vet Care',['Vet'],'EVERGREEN'),
S('PET-EARLY-ILLNESS','Which subtle changes in eating, drinking or behaviour are worth noticing early?','Pets & Animals','Health',['Vet','Pet Insurance'],'EVERGREEN'),
S('PET-PAWS','Which paw and nail problems are easiest to prevent with simple routine checks?','Pets & Animals','Grooming',['Vet','Groomer'],'EVERGREEN'),
S('PET-EARS','When do recurring ear problems need more than another clean at home?','Pets & Animals','Health',['Vet','Groomer'],'EVERGREEN'),
S('PET-NEW-RESCUE','What should a household prepare before bringing home a rescue dog or cat?','Pets & Animals','New Pets',['Rescue','Vet','Dog Trainer'],'EVERGREEN'),
S('PET-CAT-INDOOR','What does an indoor cat need to stay active and settled?','Pets & Animals','Cats',['Vet','Pet Shop'],'EVERGREEN'),
S('PET-CAT-OUTDOOR','What should cat owners check before letting a young cat outside for the first time?','Pets & Animals','Cats',['Vet','Pet Insurance'],'EVERGREEN'),
S('PET-MULTI','What helps when introducing a new pet into a home that already has animals?','Pets & Animals','Behaviour',['Vet','Dog Trainer','Rescue'],'EVERGREEN'),
S('PET-CHILDREN','What should families teach children before bringing a dog into the home?','Pets & Animals','Family Pets',['Dog Trainer','Vet'],'EVERGREEN'),
S('PET-CAR-SAFETY','What is the safest practical way to secure a dog or cat in the car?','Pets & Animals','Travel',['Vet','Pet Shop','Car Accessory'],'EVERGREEN'),
S('PET-HOLIDAY-ABROAD','What should owners sort out before taking a pet abroad?','Pets & Animals','Travel',['Vet','Travel Agent','Pet Transport'],'ANNUAL'),
S('PET-POISON','Which everyday foods and household products are most dangerous to pets?','Pets & Animals','Safety',['Vet','Pet Shop'],'EVERGREEN'),
S('PET-GARDEN-ESCAPE','Which simple garden checks reduce the chance of a dog escaping?','Pets & Animals','Safety',['Dog Trainer','Fencing','Garden Centre'],'EVERGREEN'),
S('PET-COLD','What should pet owners change during very cold weather?','Pets & Animals','Cold Weather',['Vet','Pet Shop'],'SEASONAL'),
S('PET-FIREWORK-RECOVERY','What can owners do in the days after fireworks if a pet is still unsettled?','Pets & Animals','Behaviour',['Dog Trainer','Vet'],'SEASONAL'),
S('PET-END-LIFE','Which questions help owners make better end-of-life decisions with their vet?','Pets & Animals','Senior Pets',['Vet','Pet Bereavement Service'],'EVERGREEN'),
S('PET-INSURANCE-CLAIM','What should owners keep before they ever need to make a pet-insurance claim?','Pets & Animals','Insurance',['Pet Insurance','Vet'],'EVERGREEN'),
S('PET-ROUTINE','Which simple weekly checks help owners spot pet health problems earlier?','Pets & Animals','Preventive Care',['Vet','Groomer'],'EVERGREEN'),
S('PET-SITTER-HOME','What information should you leave for a pet sitter before you go away?','Pets & Animals','Pet Care',['Pet Sitter','Vet'],'EVERGREEN'),
S('PET-ADOPT-COST','What should someone budget for in the first year after adopting a pet?','Pets & Animals','Pet Costs',['Rescue','Vet','Pet Shop'],'EVERGREEN'),
S('BIZ-CASHFLOW','Which cash-flow warning signs should a small business owner notice early?','Business','Cash Flow',['Accountant','Business Coach'],'EVERGREEN'),
S('BIZ-MARGIN','How should a small business work out which products or services are actually profitable?','Business','Profitability',['Accountant','Business Coach'],'EVERGREEN'),
S('BIZ-LATEPAY','What should a small business change if customers keep paying late?','Business','Credit Control',['Accountant','Solicitor'],'EVERGREEN'),
S('BIZ-TAX-CASH','How much should a business ring-fence for tax instead of treating it as available cash?','Money & Finance','Tax Planning',['Accountant','Bookkeeper'],'EVERGREEN'),
S('BIZ-BOOKKEEP','Which bookkeeping habits save the most pain at year end?','Business','Bookkeeping',['Accountant','Bookkeeper'],'EVERGREEN'),
S('BIZ-HIRE-FIRST','When is a small business genuinely ready to make its first hire?','Jobs & Careers','Hiring',['HR Consultant','Accountant'],'EVERGREEN'),
S('BIZ-HIRE-COST','What does an employee really cost beyond the headline salary?','Jobs & Careers','Hiring',['HR Consultant','Accountant'],'EVERGREEN'),
S('BIZ-FREELANCE','When is a freelancer or contractor a better fit than an employee?','Jobs & Careers','Workforce',['HR Consultant','Accountant'],'EVERGREEN'),
S('BIZ-ONBOARD','What should a small business have ready before a new employee’s first day?','Jobs & Careers','Onboarding',['HR Consultant','IT Provider'],'EVERGREEN'),
S('BIZ-RETENTION','Why do good employees leave small businesses, and what can an owner check first?','Jobs & Careers','Retention',['HR Consultant','Business Coach'],'EVERGREEN'),
S('BIZ-LEADS','Which lead sources are actually worth measuring for a local business?','Business','Lead Generation',['Marketing Agency','Business Coach'],'EVERGREEN'),
S('BIZ-REFERRALS','How can a small business ask for referrals without making customers uncomfortable?','Business','Referrals',['Marketing Agency','Business Coach'],'EVERGREEN'),
S('BIZ-REVIEWS','What should a local business do when good customers rarely leave reviews?','Business','Reviews',['Marketing Agency','Reputation Service'],'EVERGREEN'),
S('BIZ-GOOGLE','What should a local business keep updated on its Google Business Profile?','Business','Local Search',['SEO Consultant','Marketing Agency'],'MONTHLY'),
S('BIZ-SEO','Which local SEO basics are worth fixing before paying for more traffic?','Business','SEO',['SEO Consultant','Web Designer'],'EVERGREEN'),
S('BIZ-ADS','When should a small business stop or change an advertising campaign?','Business','Advertising',['Marketing Agency','PPC Specialist'],'EVERGREEN'),
S('BIZ-EMAIL','What should a small business email list actually be used for?','Business','Email Marketing',['Marketing Agency','CRM Consultant'],'EVERGREEN'),
S('BIZ-SOCIAL','How should a local business decide which social platform deserves its time?','Business','Social Media',['Marketing Agency','Social Media Consultant'],'EVERGREEN'),
S('BIZ-AI-FIRST','Which everyday business tasks are sensible places to use AI first?','Technology & Digital Life','AI',['IT Provider','AI Consultant'],'QUARTERLY'),
S('BIZ-CYBER-BASICS','Which basic cyber-security gaps are most dangerous for a small business?','Technology & Digital Life','Cyber Security',['IT Provider','Cyber Security'],'EVERGREEN'),
S('BIZ-BACKUP','What should a small business know about backups before something goes wrong?','Technology & Digital Life','Backups',['IT Provider'],'EVERGREEN'),
S('BIZ-PASSWORD','What is the minimum sensible password and access policy for a small team?','Technology & Digital Life','Security',['IT Provider','Cyber Security'],'EVERGREEN'),
S('BIZ-SOFTWARE','How should a small business decide whether another software subscription is worth it?','Technology & Digital Life','Software',['IT Provider','Accountant'],'EVERGREEN'),
S('BIZ-PROCESS','Which repeated task should a small business document first?','Business','Operations',['Business Coach','Operations Consultant'],'EVERGREEN'),
S('BIZ-DELEGATE','What should a business owner delegate first when they become the bottleneck?','Business','Delegation',['Business Coach','VA Service'],'EVERGREEN'),
S('BIZ-PLAN','What should a useful 90-day business plan contain?','Business','Planning',['Business Coach','Accountant'],'QUARTERLY'),
S('BIZ-CUSTOMER-PROFIT','How can a business tell which customers are profitable rather than merely busy?','Business','Profitability',['Accountant','CRM Consultant'],'EVERGREEN'),
S('BIZ-SUPPLIER','What should a small business review before renewing a major supplier agreement?','Business','Suppliers',['Solicitor','Accountant'],'ANNUAL'),
S('BIZ-PREMISES-FLEX','When does taking business premises make sense instead of staying flexible?','Property','Commercial Property',['Commercial Agent','Accountant'],'EVERGREEN'),
S('RENT-VIEWING','What should a renter check during a viewing before deciding to apply?','Property','Renting',['Letting Agent','Tenant Adviser'],'EVERGREEN'),
S('RENT-APPLICATION','What should renters prepare before applying for a home in a competitive market?','Property','Renting',['Letting Agent','Tenant Adviser'],'EVERGREEN'),
S('RENT-REFERENCE','What can slow a tenant reference check and how can applicants prepare?','Property','Renting',['Letting Agent','Referencing Service'],'EVERGREEN'),
S('RENT-GUARANTOR','When might a renter need a guarantor and what should both people understand first?','Property','Renting',['Letting Agent','Solicitor'],'EVERGREEN'),
S('RENT-HOLDING','What should a renter check before paying a holding deposit?','Property','Deposits',['Letting Agent','Tenant Adviser'],'EVERGREEN'),
S('RENT-REPAIRS','Which rental repairs should be reported immediately rather than left until later?','Property','Repairs',['Letting Agent','Property Manager','Trades'],'EVERGREEN'),
S('RENT-DAMP','What should renters and landlords record when damp or mould appears?','Property','Repairs',['Letting Agent','Surveyor','Damp Specialist'],'EVERGREEN'),
S('RENT-HEATING','What should a renter check about heating and hot water before moving in?','Property','Utilities',['Letting Agent','Heating Engineer'],'EVERGREEN'),
S('RENT-BILLS','Which household bills should a renter confirm before signing a tenancy?','Property','Costs',['Letting Agent','Utilities Adviser'],'EVERGREEN'),
S('RENT-COUNCIL-TAX','What should renters check about council tax before agreeing to a property?','Property','Costs',['Letting Agent','Council Tax Adviser'],'EVERGREEN'),
S('RENT-INTERNET','What should a renter check about broadband and mobile signal before moving in?','Property','Utilities',['Letting Agent','Broadband Provider'],'EVERGREEN'),
S('RENT-PARKING','What should renters confirm about parking before signing a tenancy?','Property','Renting',['Letting Agent','Property Manager'],'EVERGREEN'),
S('RENT-GARDEN','Who is usually responsible for garden maintenance in a rental home?','Property','Tenancy',['Letting Agent','Gardener'],'EVERGREEN'),
S('RENT-DECORATE','What changes can a renter reasonably ask to make to a home?','Property','Tenancy',['Letting Agent','Tenant Adviser'],'EVERGREEN'),
S('RENT-RENEW','What should a tenant review before agreeing to renew a tenancy?','Property','Tenancy',['Letting Agent','Tenant Adviser'],'ANNUAL'),
S('RENT-NOTICE','What should renters check when they receive notice that a tenancy may end?','Property','Rights',['Tenant Adviser','Solicitor'],'CHANGE_TRIGGERED'),
S('RENT-INSPECTION','What should tenants and landlords expect from a routine property inspection?','Property','Tenancy',['Letting Agent','Property Manager'],'EVERGREEN'),
S('RENT-ROOMMATE','What should housemates agree before taking a joint tenancy?','Property','Shared Renting',['Letting Agent','Solicitor'],'EVERGREEN'),
S('RENT-BREAKCLAUSE','What should both sides understand before relying on a break clause?','Property','Tenancy',['Letting Agent','Solicitor'],'EVERGREEN'),
S('RENT-FURNISHED','When is a furnished rental genuinely better value than an unfurnished one?','Property','Renting',['Letting Agent','Furniture Supplier'],'EVERGREEN'),
S('RENT-MOVE-COST','Which moving costs should renters budget for beyond the deposit and first rent?','Property','Moving',['Letting Agent','Removals'],'EVERGREEN'),
S('RENT-AREA','How should a renter compare two areas when the monthly rents look similar?','Property','Local Market',['Letting Agent','Relocation Service'],'QUARTERLY'),
S('RENT-COMMUTE','How much should commute cost and time influence where someone rents?','Property','Local Market',['Letting Agent','Transport Adviser'],'EVERGREEN'),
S('RENT-SUPPLY','What does low rental supply actually mean for someone looking for a home?','Property','Local Market',['Letting Agent','Property Manager'],'MONTHLY'),
S('RENT-SCAM','Which warning signs suggest a rental listing or payment request could be a scam?','Property','Safety',['Letting Agent','Tenant Adviser'],'EVERGREEN'),
S('RENT-ENERGY','What should renters check on an EPC before taking a home?','Property','Energy',['Letting Agent','Energy Assessor'],'EVERGREEN'),
S('RENT-INSURANCE','Which insurance does a renter need, and which cover belongs to the landlord?','Property','Insurance',['Insurance Broker','Letting Agent'],'EVERGREEN'),
S('RENT-CHECKIN','What should a tenant do in the first 48 hours after moving into a rental?','Property','Tenancy',['Letting Agent','Property Manager'],'EVERGREEN'),
S('RENT-AGENT','What should renters ask before choosing or trusting a letting agent?','Property','Letting Agents',['Letting Agent','Tenant Adviser'],'EVERGREEN'),
S('RENT-LANDLORD-CONTACT','What contact details and repair process should a tenant have from day one?','Property','Tenancy',['Letting Agent','Property Manager'],'EVERGREEN'),
S('MONEY-BUDGET','What is the simplest way to build a household budget that survives a normal month?','Money & Finance','Budgeting',['Financial Adviser','Bank'],'EVERGREEN'),
S('MONEY-EMERGENCY','How much emergency cash is realistic for a household to build first?','Money & Finance','Savings',['Financial Adviser','Bank'],'EVERGREEN'),
S('MONEY-DEBT-ORDER','Which debts should someone usually investigate first when money is tight?','Money & Finance','Debt',['Debt Adviser','Financial Adviser'],'EVERGREEN'),
S('MONEY-CREDITCARD','When is a balance-transfer credit card helpful, and what can make it expensive?','Money & Finance','Credit Cards',['Financial Adviser','Debt Adviser'],'EVERGREEN'),
S('MONEY-OVERDRAFT','When does an overdraft stop being a short-term tool and become a warning sign?','Money & Finance','Debt',['Bank','Debt Adviser'],'EVERGREEN'),
S('MONEY-CREDIT-SCORE','Which actions actually affect a credit file before applying for borrowing?','Money & Finance','Credit',['Mortgage Broker','Financial Adviser'],'EVERGREEN'),
S('MONEY-SAVINGS-RATE','When is it worth moving cash savings to a different account?','Money & Finance','Savings',['Bank','Financial Adviser'],'MONTHLY'),
S('MONEY-CASH-ISA','What should someone compare before choosing a cash ISA?','Money & Finance','Savings',['Financial Adviser','Bank'],'ANNUAL'),
S('MONEY-INVEST-FIRST','What should a beginner sort out before investing for the first time?','Money & Finance','Investing',['Financial Adviser'],'EVERGREEN'),
S('MONEY-PENSION-CHECK','Which pension details are worth checking once a year?','Money & Finance','Pensions',['Financial Adviser','Pension Adviser'],'ANNUAL'),
S('MONEY-PENSION-CONSOLIDATE','When can combining old pensions simplify things, and when does it need extra care?','Money & Finance','Pensions',['Financial Adviser','Pension Adviser'],'EVERGREEN'),
S('MONEY-RETIRE-BUDGET','How can someone estimate the monthly income they may need in retirement?','Money & Finance','Retirement',['Financial Adviser','Pension Adviser'],'EVERGREEN'),
S('MONEY-INSURANCE-LIFE','Who should consider life insurance and what should they compare first?','Money & Finance','Insurance',['Insurance Broker','Financial Adviser'],'EVERGREEN'),
S('MONEY-INCOME-PROTECT','When is income protection worth investigating?','Money & Finance','Insurance',['Insurance Broker','Financial Adviser'],'EVERGREEN'),
S('MONEY-HOME-INSURE','What should homeowners compare before renewing buildings and contents insurance?','Money & Finance','Insurance',['Insurance Broker'],'ANNUAL'),
S('MONEY-CAR-RENEW','What should drivers compare before auto-renewing car insurance?','Money & Finance','Insurance',['Insurance Broker'],'ANNUAL'),
S('MONEY-ENERGY','What should a household check before changing an energy tariff?','Money & Finance','Household Bills',['Energy Adviser','Financial Adviser'],'QUARTERLY'),
S('MONEY-PHONE','When is a SIM-only deal better value than replacing a phone on contract?','Money & Finance','Household Bills',['Mobile Provider','Financial Adviser'],'ANNUAL'),
S('MONEY-BROADBAND','What should a household compare before renewing broadband?','Money & Finance','Household Bills',['Broadband Provider'],'ANNUAL'),
S('MONEY-SUBSCRIPTIONS','Which subscriptions are easiest to miss when trying to cut monthly spending?','Money & Finance','Household Bills',['Financial Adviser'],'QUARTERLY'),
S('MONEY-GROCERIES','Which grocery-shopping habits make the biggest difference to a monthly food bill?','Money & Finance','Household Spending',['Budget Coach'],'EVERGREEN'),
S('MONEY-CAR-COST','What does a car really cost each month once the obvious payment is excluded?','Money & Finance','Transport Costs',['Financial Adviser','Garage'],'EVERGREEN'),
S('MONEY-CHILDCARE','How should a family compare childcare options when the headline prices are misleading?','Money & Finance','Family Costs',['Financial Adviser','Childcare Provider'],'EVERGREEN'),
S('MONEY-HOLIDAY','How can a household set a holiday budget without putting the trip on long-term debt?','Money & Finance','Travel Budget',['Financial Adviser','Travel Agent'],'EVERGREEN'),
S('MONEY-CHRISTMAS','What is the least painful way to spread the cost of Christmas across the year?','Money & Finance','Seasonal Budget',['Financial Adviser'],'SEASONAL'),
S('MONEY-TAX-CODE','What should an employee check if their tax code changes unexpectedly?','Money & Finance','Tax',['Accountant','Tax Adviser'],'CHANGE_TRIGGERED'),
S('MONEY-SELFEMPLOYED-TAX','How much should a self-employed person set aside for tax as money comes in?','Money & Finance','Tax',['Accountant','Bookkeeper'],'EVERGREEN'),
S('MONEY-SIDE-HUSTLE','Which money and tax basics should someone understand before starting a side income?','Money & Finance','Extra Income',['Accountant','Business Adviser'],'EVERGREEN'),
S('MONEY-PAYRISE','What should someone do with a pay rise before lifestyle costs absorb it?','Money & Finance','Income',['Financial Adviser'],'EVERGREEN'),
S('MONEY-BONUS','How should someone think about a one-off bonus or windfall before spending it?','Money & Finance','Income',['Financial Adviser'],'EVERGREEN'),
S('MONEY-MORTGAGE-OVERPAY','When is mortgage overpayment worth comparing with saving or investing instead?','Money & Finance','Mortgages',['Mortgage Broker','Financial Adviser'],'EVERGREEN'),
S('MONEY-MORTGAGE-FIX','What should a homeowner compare before choosing a two-year or five-year mortgage fix?','Money & Finance','Mortgages',['Mortgage Broker'],'MONTHLY'),
S('MONEY-DEBT-CONSOLIDATE','When can debt consolidation reduce pressure, and when can it make things worse?','Money & Finance','Debt',['Debt Adviser','Mortgage Broker'],'EVERGREEN'),
S('MONEY-BUY-NOW','What should someone check before using buy-now-pay-later for a bigger purchase?','Money & Finance','Credit',['Debt Adviser','Financial Adviser'],'EVERGREEN'),
S('MONEY-FRAUD','Which payment requests should make someone stop before sending money?','Money & Finance','Fraud',['Bank','Fraud Adviser'],'EVERGREEN'),
S('MONEY-JOINT','What should couples agree before combining some or all of their finances?','Money & Finance','Household Finance',['Financial Adviser'],'EVERGREEN')
];
function normal(s=''){return String(s).toLowerCase().replace(/\[location\]/g,'').replace(/[^a-z0-9]+/g,' ').trim()}
function renderText(q,publication,date){const p=place(publication);const d=date?new Date(date):new Date();const month=d.toLocaleString('en-GB',{month:'long'});return String(q).replace(/\[LOCATION\]/g,p).replace(/\[MONTH\]/g,month)}
function eligible(publication){if(root.PublicationProfileCore){const profile=PublicationProfileCore.get(publication);return SUBJECTS.filter(s=>PublicationProfileCore.subjectAllowed(profile,s))}const f=family(publication);if(f==='TASTE_TRAIL')return SUBJECTS.filter(s=>/^FOOD-/.test(s.id));const acc=new Set((PROFILES[f]||PROFILES.SPOTLIGHT).accept);return SUBJECTS.filter(s=>acc.has(s.category))}
function articleFromSubject(subject,publication,order,date){const q=renderText(subject.q,publication,date);return {order,mode:'CREATE NEW',subject_mode:'LOCALISE',master_subject_id:subject.id,master_category:subject.category,master_subcategory:subject.subcategory,recurrence:subject.recurrence,partner_lanes:subject.partners,title:q,question:q,real_life_question:q,problem:q,hook:q,reader:'Reader who wants a clear answer before making a decision',value:'A current answer using the right local or niche evidence',article_length:'FULL',core_subject:subject.q,local_proof:`Research the current ${place(publication)} version. Replace every location-sensitive fact, rule, price, example and recommendation.`,evidence:'Fresh research required before production. Use current official, first-party and reliable local or specialist sources.',life_lane:subject.category,lane:subject.category,partner_path:subject.partners.join(' / ')||'Open',cta_type:'None',cta_text:'',stance:'PRACTICAL',why_now:`Reusable Master Subject · ${subject.recurrence}. Current/local evidence required for this article version.`,countercase:'',source_signal:`MASTER_SUBJECT | ${subject.id}`,source_url:'',writing_mode:'AUTO',editorDecision:'SUBJECT BANK'} }
function currentSignalArticle(signal,publication,order){const q=String(signal?.question||signal?.signal||signal?.title||'').trim();return {order,mode:'CREATE NEW',subject_mode:'CURRENT',master_subject_id:'',title:q,question:q,real_life_question:q,problem:q,hook:q,reader:'Local reader',value:'A current, specific answer',article_length:'FULL',core_subject:q,local_proof:`Verify named ${place(publication)} proof.`,evidence:'Fresh research required before production.',life_lane:String(signal?.lane_hint||'Local News'),lane:String(signal?.lane_hint||'Local News'),partner_path:'Open',cta_type:'None',cta_text:'',stance:'PRACTICAL',why_now:String(signal?.why_now||'Current local opportunity'),countercase:'',source_signal:String(signal?.signal_type||'CURRENT'),source_url:String(signal?.source_url||''),writing_mode:'AUTO',editorDecision:'CURRENT SIGNAL'} }
function buildPortfolio({publication,history=[],signals=[],count=30,date}){
 const used=new Set(),out=[];const htxt=(history||[]).map(x=>normal(typeof x==='string'?x:(x.title||x.question||'')));
 const add=a=>{const k=a.master_subject_id||normal(a.title);if(!k||used.has(k))return false;if(htxt.some(h=>h&&normal(a.title)===h))return false;used.add(k);a.order=out.length+1;out.push(a);return true};
 // Current/local stories are a minority. The reusable bank is the dependable core.
 for(const s of (signals||[]).filter(x=>String(x.signal_lane||'').toUpperCase()==='LOCAL').slice(0,6)){if(out.length>=count)break;add(currentSignalArticle(s,publication,out.length+1))}
 for(const s of eligible(publication)){if(out.length>=count)break;add(articleFromSubject(s,publication,out.length+1,date))}
 // portable current signals may top up only after the Master Subject Bank
 for(const s of (signals||[]).filter(x=>String(x.signal_lane||'').toUpperCase()==='PORTABLE')){if(out.length>=count)break;add(currentSignalArticle(s,publication,out.length+1))}
 return out.slice(0,count).map((a,i)=>({...a,order:i+1}));
}

// Spotlight is a broad local-life publication. These are editorial guardrails, not rigid quotas.
const SPOTLIGHT_BALANCE={
 HOME_MONEY:6,
 FOOD_DISCOVERY:5,
 LOCAL_LIFE:6,
 FAMILY:3,
 HEALTH:2,
 PETS:2,
 MOTORING:2,
 CONSUMER:2,
 BUSINESS:2
};
function balanceGroup(item={}){
 const id=String(item.id||item.master_subject_id||'').toUpperCase();
 const category=String(item.category||item.master_category||item.life_lane||item.lane||'').toLowerCase();
 const sub=String(item.subcategory||item.master_subcategory||'').toLowerCase();
 const text=String(item.q||item.title||item.question||'').toLowerCase();
 if(/^MOTOR-/.test(id)||/motoring/.test(category)||/\bcar\b|\bmot\b|driv|parking|tyre/.test(text))return 'MOTORING';
 if(/^HEALTH-/.test(id)||/health|fitness/.test(category)||/dentist|physio|health|pain|ache/.test(text))return 'HEALTH';
 if(/^PET-/.test(id)||/pets/.test(category)||/\bdog\b|\bpet\b|\bvet\b|puppy|groomer/.test(text))return 'PETS';
 if(/^FAMILY-/.test(id)||/family|school/.test(category+' '+sub)||/child|school|family|parent/.test(text))return 'FAMILY';
 if(/^FOOD-/.test(id)||/restaurant|food & dining|new in town/.test(category)||/restaurant|cafe|coffee|pub|brunch|breakfast|roast|takeaway|girls.? night|cocktail/.test(text))return 'FOOD_DISCOVERY';
 if(/property|money|home & garden|travel & holidays/.test(category)||/mortgage|house|home|property|rent|landlord|deposit|survey|conveyanc|estate agent|buyer|seller|council tax|saving|bill|damp|condensation|property chain/.test(text))return 'HOME_MONEY';
 if(/shopping|technology/.test(category)||/phone|handset|shopping|digital|subscription/.test(text))return 'CONSUMER';
 if(/business|jobs|guides/.test(category)||/local business|local expert/.test(text))return 'BUSINESS';
 if(/^LOCAL-/.test(id)||/things to do|outdoors|entertainment|history|opinion|council/.test(category)||/weekend|local fact|market town|village|day out|what can you do|where should you go after dinner/.test(text))return 'LOCAL_LIFE';
 return 'LOCAL_LIFE';
}
function spotlightSuitable(subject){
 // Avoid destination/tourist subjects that read like a travel guide rather than a local publication.
 if(subject.category==='Travel & Holidays')return false;
 if(/^BIZ-/.test(subject.id))return false;
 if(['LOCAL-EXPERT','DEST-MARKET','DEST-SHOP'].includes(subject.id))return false;
 if(/^DEST-/.test(subject.id)&&!['DEST-RAIN','DEST-NIGHT','DEST-MARKET','DEST-KIDS','DEST-COUPLES','DEST-SHOP'].includes(subject.id))return false;
 return true;
}
function partnerNames(item={}){
 const raw=item.partners||item.partner_lanes||item.partner_path||[];
 if(Array.isArray(raw))return raw.map(x=>String(x).trim()).filter(Boolean);
 return String(raw).split(/\s*\/\s*|\s*,\s*/).map(x=>x.trim()).filter(Boolean).filter(x=>x.toLowerCase()!=='open');
}
function buildBalancedPortfolio({publication,history=[],existing=[],signals=[],count=30,date}){
 const profile=publicationProfile(publication);
 if((profile?.balanceStrategy||family(publication))!=='SPOTLIGHT')return buildPortfolio({publication,history,signals,count,date});
 const htxt=(history||[]).map(x=>normal(typeof x==='string'?x:(x.title||x.question||'')));
 const counts={};Object.keys(SPOTLIGHT_BALANCE).forEach(k=>counts[k]=0);
 const usedPartners=new Set();
 for(const x of (existing||[])){const g=balanceGroup(x);counts[g]=(counts[g]||0)+1;for(const p of partnerNames(x))usedPartners.add(p.toLowerCase())}
 const pool=eligible(publication).filter(spotlightSuitable).filter(s=>{const title=renderText(s.q,publication,date);return !htxt.some(h=>h&&normal(title)===h)});
 const selected=[],usedIds=new Set();let lastGroup='';
 while(selected.length<count){
  let best=null,bestScore=-1e9;
  for(const s of pool){
   if(usedIds.has(s.id))continue;
   const title=renderText(s.q,publication,date);
   if(selected.some(a=>normal(a.title)===normal(title)))continue;
   const g=balanceGroup(s),goal=SPOTLIGHT_BALANCE[g]||2,current=counts[g]||0;
   const deficit=Math.max(0,goal-current);
   let score=deficit*10-(current>=goal?(current-goal+1)*6:0);
   if(g!==lastGroup)score+=1.5;
   const ps=partnerNames(s);
   if(ps[0]&&!usedPartners.has(ps[0].toLowerCase()))score+=2;
   score+=Math.min(1.5,ps.filter(p=>!usedPartners.has(p.toLowerCase())).length*.5);
   if(['FOOD_DISCOVERY','LOCAL_LIFE','FAMILY'].includes(g))score+=1;
   if(score>bestScore){bestScore=score;best=s}
  }
  if(!best)break;
  usedIds.add(best.id);const g=balanceGroup(best);counts[g]=(counts[g]||0)+1;lastGroup=g;for(const p of partnerNames(best))usedPartners.add(p.toLowerCase());selected.push(articleFromSubject(best,publication,selected.length+1,date));
 }
 return selected.map((a,i)=>({...a,order:i+1,balance_group:balanceGroup(a)}));
}
// Replacement is issue-scoped only. It never mutates SUBJECTS or removes a reusable Master Subject.
function replacement({publication,plan,current,date}){const occupied=new Set((plan?.articles||[]).filter(a=>Number(a.order)!==Number(current?.order)).map(a=>a.master_subject_id||normal(a.title)));for(const s of eligible(publication)){if(occupied.has(s.id)||s.id===current?.master_subject_id)continue;return articleFromSubject(s,publication,Number(current?.order)||1,date)}return null}
function recurrenceOptions(){return ['ONE_TIME','WEEKLY','MONTHLY','QUARTERLY','SEASONAL','ANNUAL','EVERGREEN','CHANGE_TRIGGERED']}
root.MasterSubjectCore={RECURRENCE,PROFILES,SUBJECTS,SPOTLIGHT_BALANCE,family,publicationProfile,place,eligible,balanceGroup,buildPortfolio,buildBalancedPortfolio,replacement,articleFromSubject,recurrenceOptions};
})(typeof window!=='undefined'?window:globalThis);
