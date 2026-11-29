import { Equipment } from '../types';

export const VILLAGES = [
  'All',
  'Siruguppa',
  'Kampli',
  'Kurugodu',
  'Tekkalakote',
  'Hospet',
  'Sandur',
  'Moka',
  'Halakundi',
  'Kudligi',
  'Sirigeri'
];

export const CATEGORIES = [
  'All',
  'Tractor',
  'Harvester',
  'Power tiller',
  'Seed drill',
  'Rotavator',
  'Sprayer',
  'Water pump'
];

export const CATEGORY_DEFAULT_IMAGES: Record<string, string> = {
  Tractor: '/images/equipment/john_deere_tractor.jpg',
  Harvester: '/images/equipment/claas_combine.jpg',
  'Power tiller': '/images/equipment/vst_shakti_tiller.jpg',
  'Seed drill': '/images/equipment/monosem_planter.jpg',
  Rotavator: '/images/equipment/rotavator.jpg',
  Sprayer: '/images/equipment/boom_sprayer.jpg',
  'Water pump': '/images/equipment/borewell_water_pump.jpg'
};

export const getDefaultEquipmentImage = (category: string): string =>
  CATEGORY_DEFAULT_IMAGES[category] || CATEGORY_DEFAULT_IMAGES.Tractor;

export const CATEGORY_SUBTYPES: Record<string, string[]> = {
  'Tractor': [
    'All Tractor Types',
    '4WD Heavy Plowing (4x4)',
    '2WD Multi-Purpose Utility',
    'Wetland Paddy Puddling (Cage Wheels)',
    'High-Torque Hard Soil Deep Tiller',
    'Heavy Haulage & APMC Transport',
    'Rotavator & PTO Specialist',
    'Compact Orchard & Vineyard 4WD'
  ],
  'Harvester': [
    'All Harvester Types',
    'Rubber-Track Wetland Paddy Harvester',
    'Multi-Crop Self-Propelled Combine',
    'Compact Track Rice Harvester'
  ],
  'Power tiller': [
    'All Tiller Types',
    '13 HP Wetland Rotary Tiller',
    '15 HP Heavy Soil Tiller with Seat',
    'Compact Inter-Row Power Weeder'
  ],
  'Seed drill': [
    'All Planter Types',
    '9-Row Zero-Till Seed Drill',
    'Precision Multi-Crop Planter',
    'Broad Bed Furrow (BBF) Planter'
  ],
  'Rotavator': [
    'All Rotavator Types',
    '7-Foot Heavy Duty Rotavator',
    '6-Foot Paddy Puddling Rotavator',
    '5-Foot Compact Orchard Rotavator'
  ],
  'Sprayer': [
    'All Sprayer Types',
    '16-Foot Motorized Boom Sprayer',
    '500-Liter Tractor-Mounted HTP Sprayer',
    'Orchard High-Pressure Mist Gun'
  ],
  'Water pump': [
    'All Pump Types',
    '5 HP High-Head Diesel Pump',
    '7.5 HP High-Discharge Canal Lift Pump',
    '3.5 HP Portable Wheelbarrow Pump'
  ]
};

export const DEMO_EQUIPMENT: Equipment[] = [
  // ==========================================
  // 1. TRACTORS (7 Types)
  // ==========================================
  {
    id: 1,
    name: 'John Deere 5050D 50HP 4WD Heavy Plowing Tractor',
    category: 'Tractor',
    equipment_subtype: '4WD Heavy Plowing (4x4)',
    tractor_type: '4WD Heavy Plowing (4x4)',
    description: 'Heavy-duty 50 HP 4-Wheel Drive diesel tractor equipped with power steering, dual clutch, and 1600kg hydraulic lift. Specially weighted for deep mouldboard plowing, sub-soiling, and laser leveling in Siruguppa black cotton soil.',
    specifications: {
      'Subtype': '4WD Heavy Plowing (4x4)',
      'Engine Power': '50 HP @ 2100 RPM Turbo',
      'Drive System': '4WD (All Wheel Drive)',
      'Cylinders': '3 Cylinders Turbocharged',
      'Lifting Capacity': '1600 kg',
      'Village Hub': 'Siruguppa APMC Yard'
    },
    location: 'Siruguppa, Bellary District',
    village: 'Siruguppa',
    distance_from_bellary: '45 km from Bellary',
    units_available: 3,
    suitable_crops: 'Cotton, Paddy, Chilli',
    rental_price_per_day: 1500,
    purchase_price: 825000,
    is_available_for_rent: true,
    is_available_for_purchase: true,
    image_url: '/images/equipment/john_deere_tractor.jpg',
    owner_name: 'Manjunath Gowda (ಮಂಜುನಾಥ್ ಗೌಡ)',
    owner_phone: '+91 98450 33445',
    owner_id: 2
  },
  {
    id: 2,
    name: 'Mahindra 575 DI Sarpanch 45HP 2WD Multi-Purpose Tractor',
    category: 'Tractor',
    equipment_subtype: '2WD Multi-Purpose Utility',
    tractor_type: '2WD Multi-Purpose Utility',
    description: 'Classic 45 HP 4-cylinder multi-purpose farm tractor. Renowned across Kampli for extraordinary fuel economy with rotavator, cultivator, disc harrow, and general field leveling. Oil-immersed disc brakes.',
    specifications: {
      'Subtype': '2WD Multi-Purpose Farm Tractor',
      'Engine Power': '45 HP @ 1900 RPM',
      'Drive System': '2WD (Rear Wheel Drive)',
      'Cylinders': '4 Cylinders Water Cooled',
      'Lifting Capacity': '1500 kg',
      'Village Hub': 'Kampli Sugar Factory Cross'
    },
    location: 'Kampli, Bellary District',
    village: 'Kampli',
    distance_from_bellary: '32 km from Bellary',
    units_available: 4,
    suitable_crops: 'Paddy, Sugarcane, Banana, Chilli',
    rental_price_per_day: 1350,
    purchase_price: 695000,
    is_available_for_rent: true,
    is_available_for_purchase: true,
    image_url: '/images/equipment/mahindra_tractor.jpg',
    owner_name: 'Rudrappa Shettar',
    owner_phone: '+91 94481 77889',
    owner_id: 2
  },
  {
    id: 3,
    name: 'Kubota MU4501 4WD Wetland Paddy Puddling Tractor',
    category: 'Tractor',
    equipment_subtype: 'Wetland Paddy Puddling (Cage Wheels)',
    tractor_type: 'Wetland Paddy Puddling (Cage Wheels)',
    description: 'Japanese engineered 45 HP 4WD tractor designed specifically for wet paddy puddling in the Tungabhadra river valley. Equipped with dual-cone waterproof mechanical seals and attachable steel paddle cage wheels that eliminate mud sticking.',
    specifications: {
      'Subtype': 'Wetland Paddy Puddler (Cage Wheels)',
      'Engine Power': '45 HP 4-Valve E-CDIS Engine',
      'Drive System': '4WD with High Ground Clearance',
      'Puddling Kit': 'Paddle Cage Wheels Included',
      'Village Hub': 'Kampli River Road'
    },
    location: 'Kampli, Bellary District',
    village: 'Kampli',
    distance_from_bellary: '32 km from Bellary',
    units_available: 3,
    suitable_crops: 'Wetland Paddy (Rice)',
    rental_price_per_day: 1600,
    purchase_price: 890000,
    is_available_for_rent: true,
    is_available_for_purchase: true,
    image_url: '/images/equipment/kubota_tractor.jpg',
    owner_name: 'Veerabhadrappa',
    owner_phone: '+91 99001 22334',
    owner_id: 2
  },
  {
    id: 4,
    name: 'Swaraj 855 FE 55HP High-Torque Hard Soil Deep Tiller',
    category: 'Tractor',
    equipment_subtype: 'High-Torque Hard Soil Deep Tiller',
    tractor_type: 'High-Torque Hard Soil Deep Tiller',
    description: 'Legendary 55 HP tractor with 3478cc high-displacement engine. Unbeatable pulling torque in Kurugodu black cotton soils during hardpan summer tilling, 9-tyne cultivator operations, and direct threshing.',
    specifications: {
      'Subtype': 'High-Torque Deep Tillage Tractor',
      'Engine Power': '55 HP @ 2000 RPM',
      'Cylinders': '3 Cylinders 3478 cc High Torque',
      'Lifting Capacity': '2000 kg Heavy-Duty',
      'Village Hub': 'Kurugodu Main Bus Stand'
    },
    location: 'Kurugodu, Bellary District',
    village: 'Kurugodu',
    distance_from_bellary: '24 km from Bellary',
    units_available: 2,
    suitable_crops: 'Cotton, Chilli, Maize, Sunflower',
    rental_price_per_day: 1550,
    purchase_price: 840000,
    is_available_for_rent: true,
    is_available_for_purchase: true,
    image_url: '/images/equipment/swaraj_tractor.jpg',
    owner_name: 'Sharanappa Goudar',
    owner_phone: '+91 97400 55667',
    owner_id: 2
  },
  {
    id: 5,
    name: 'Eicher 557 Heavy Haulage & APMC Transport 50HP Tractor',
    category: 'Tractor',
    equipment_subtype: 'Heavy Haulage & APMC Transport',
    tractor_type: 'Heavy Haulage & APMC Transport',
    description: 'Specialized 50 HP haulage tractor with air-cooled fuel-efficient engine, reinforced rear axle, and heavy-duty hitch. The top choice in Tekkalakote and Siruguppa for transporting 10-12 ton sugarcane trolleys and cotton bails to market.',
    specifications: {
      'Subtype': 'Heavy Haulage & Transport Tractor',
      'Engine Power': '50 HP Air Cooled Engine',
      'Haulage Rating': 'Up to 12 Ton Trolley Capacity',
      'Village Hub': 'Tekkalakote Market Yard'
    },
    location: 'Tekkalakote, Bellary District',
    village: 'Tekkalakote',
    distance_from_bellary: '40 km from Bellary',
    units_available: 3,
    suitable_crops: 'Sugarcane Haulage, Paddy Bags, Cotton Bails',
    rental_price_per_day: 1400,
    purchase_price: 760000,
    is_available_for_rent: true,
    is_available_for_purchase: true,
    image_url: '/images/equipment/powertrac_tractor.jpg',
    owner_name: 'Kotresh Doddamani',
    owner_phone: '+91 99455 66778',
    owner_id: 2
  },
  {
    id: 6,
    name: 'Powertrac Euro 50 Next Heavy Rotavator Specialist Tractor',
    category: 'Tractor',
    equipment_subtype: 'Rotavator & PTO Specialist',
    tractor_type: 'Rotavator & PTO Specialist',
    description: '52 HP tractor engineered with dual-clutch independent multi-speed PTO (540 & 1000 RPM) and Sensi-1 hydraulic control. Produces fine pulverized seedbed with 7-foot rotavators in a single pass across Moka fields.',
    specifications: {
      'Subtype': 'Rotavator & Fine Seedbed Specialist',
      'Engine Power': '52 HP 3-Cylinder AVL Technology',
      'PTO System': 'Dual Clutch Multi-Speed & Reverse PTO',
      'Village Hub': 'Moka Raitha Samparka Kendra'
    },
    location: 'Moka, Bellary District',
    village: 'Moka',
    distance_from_bellary: '18 km from Bellary',
    units_available: 2,
    suitable_crops: 'Bengal Gram, Sunflower, Maize, Cotton',
    rental_price_per_day: 1450,
    purchase_price: 795000,
    is_available_for_rent: true,
    is_available_for_purchase: true,
    image_url: '/images/equipment/powertrac_tractor.jpg',
    owner_name: 'Hampanna Badiger',
    owner_phone: '+91 97311 88990',
    owner_id: 2
  },
  {
    id: 7,
    name: 'Mahindra OJA 2127 4WD Orchard & Vineyard Mini Tractor',
    category: 'Tractor',
    equipment_subtype: 'Compact Orchard & Vineyard 4WD',
    tractor_type: 'Compact Orchard & Vineyard 4WD',
    description: 'Ultra-compact 27 HP 4-wheel-drive tractor with 36-inch narrow track and 2.2-meter ultra-short turning radius. Engineered for Sandur valley pomegranate, fig, and vineyard inter-row spraying and weed mulching.',
    specifications: {
      'Subtype': 'Compact Orchard & Vineyard 4WD',
      'Engine Power': '27 HP 3-Cylinder mDiesel',
      'Drive System': '4WD (Four Wheel Drive)',
      'Track Width': 'Ultra Narrow 36 inches',
      'Village Hub': 'Sandur Orchard Cooperative'
    },
    location: 'Sandur, Bellary District',
    village: 'Sandur',
    distance_from_bellary: '30 km from Bellary',
    units_available: 3,
    suitable_crops: 'Pomegranate, Grapes, Fig, Sugarcane Interculture',
    rental_price_per_day: 950,
    purchase_price: 540000,
    is_available_for_rent: true,
    is_available_for_purchase: true,
    image_url: '/images/equipment/mini_tractor.jpg',
    owner_name: 'Rajashekar Reddy',
    owner_phone: '+91 98800 99887',
    owner_id: 2
  },

  // ==========================================
  // 2. HARVESTERS (3 Types)
  // ==========================================
  {
    id: 8,
    name: 'Claas Crop Tiger 30 Rubber-Track Paddy Harvester',
    category: 'Harvester',
    equipment_subtype: 'Rubber-Track Wetland Paddy Harvester',
    description: 'Specialized rubber-track combine harvester engineered specifically for wetland paddy fields in the Tungabhadra river valley. Navigates soggy soils without sinking, with 98% grain recovery.',
    specifications: {
      'Subtype': 'Rubber-Track Wetland Paddy Harvester',
      'Engine Power': '76 HP Diesel Engine',
      'Drive': 'Full Rubber Tracks (Mud Floating)',
      'Cutter Bar Width': '7.2 Feet Wide',
      'Grain Tank': '1200 Liters Capacity',
      'Village Hub': 'Siruguppa Tungabhadra Basin'
    },
    location: 'Siruguppa, Bellary District',
    village: 'Siruguppa',
    distance_from_bellary: '45 km from Bellary',
    units_available: 2,
    suitable_crops: 'Wetland Paddy (Rice)',
    rental_price_per_day: 3800,
    purchase_price: 1850000,
    is_available_for_rent: true,
    is_available_for_purchase: true,
    image_url: "/images/equipment/claas_combine.jpg",
    owner_name: 'Manjunath Gowda',
    owner_phone: '+91 98450 33445',
    owner_id: 2
  },
  {
    id: 9,
    name: 'Preet 987 Self-Propelled Multi-Crop Combine Harvester',
    category: 'Harvester',
    equipment_subtype: 'Multi-Crop Self-Propelled Combine',
    description: 'Heavy-duty multi-crop wheeled combine harvester with 14-foot cutter bar, double blower cleaning fan, and hydraulic grain unloading auger. Best suited for maize, sunflower, soybean, and bengal gram harvesting.',
    specifications: {
      'Subtype': 'Multi-Crop Self-Propelled Combine',
      'Engine Power': '101 HP 6-Cylinder Engine',
      'Cutter Bar Width': '14 Feet Large Header',
      'Grain Unloader': 'High Speed Auger Pipe',
      'Village Hub': 'Kampli APMC Yard'
    },
    location: 'Kampli, Bellary District',
    village: 'Kampli',
    distance_from_bellary: '32 km from Bellary',
    units_available: 2,
    suitable_crops: 'Maize, Sunflower, Bengal Gram, Soya',
    rental_price_per_day: 4200,
    purchase_price: 2350000,
    is_available_for_rent: true,
    is_available_for_purchase: true,
    image_url: "/images/equipment/combine_harvester.jpg",
    owner_name: 'Veerabhadrappa',
    owner_phone: '+91 99001 22334',
    owner_id: 2
  },
  {
    id: 10,
    name: 'Kubota DC-68G Compact Track Rice Harvester',
    category: 'Harvester',
    equipment_subtype: 'Compact Track Rice Harvester',
    description: 'Agile, fuel-efficient compact tracked combine designed for small terraced plots and medium canal basins in Kurugodu. Quick turning radius and low grain loss.',
    specifications: {
      'Subtype': 'Compact Track Rice Harvester',
      'Engine Power': '68 HP Direct Injection Turbo',
      'Cutter Width': '6.5 Feet',
      'Operating Speed': '1.8 m/sec Fast Harvest',
      'Village Hub': 'Kurugodu Canal Crossing'
    },
    location: 'Kurugodu, Bellary District',
    village: 'Kurugodu',
    distance_from_bellary: '24 km from Bellary',
    units_available: 1,
    suitable_crops: 'Paddy, Wheat, Barley',
    rental_price_per_day: 3400,
    purchase_price: 1620000,
    is_available_for_rent: true,
    is_available_for_purchase: true,
    image_url: "/images/equipment/paddy_harvester.jpg",
    owner_name: 'Basavaraj Patil',
    owner_phone: '+91 94482 11223',
    owner_id: 1
  },

  // ==========================================
  // 3. POWER TILLERS (3 Types)
  // ==========================================
  {
    id: 11,
    name: 'VST Shakti 130 DI 13HP Wetland Rotary Power Tiller',
    category: 'Power tiller',
    equipment_subtype: '13 HP Wetland Rotary Tiller',
    description: 'Lightweight, powerful single-cylinder 13 HP diesel tiller with 18-blade rotary tiller. Indispensable for small farmers in Kurugodu for vegetable inter-cultivation and paddy wet tilling.',
    specifications: {
      'Subtype': '13 HP Wetland Rotary Tiller',
      'Engine Power': '13 HP @ 2400 RPM',
      'Tilling Width': '600 mm Rotary',
      'Blades': '18 Rotary Tilling Blades',
      'Village Hub': 'Kurugodu South Colony'
    },
    location: 'Kurugodu, Bellary District',
    village: 'Kurugodu',
    distance_from_bellary: '24 km from Bellary',
    units_available: 5,
    suitable_crops: 'Paddy, Chilli, Vegetables, Onion',
    rental_price_per_day: 550,
    purchase_price: 195000,
    is_available_for_rent: true,
    is_available_for_purchase: true,
    image_url: "/images/equipment/vst_shakti_tiller.jpg",
    owner_name: 'Basavaraj Patil',
    owner_phone: '+91 94482 11223',
    owner_id: 1
  },
  {
    id: 12,
    name: 'Mega T 15 DI Deluxe Power Tiller with Seat & Trailer',
    category: 'Power tiller',
    equipment_subtype: '15 HP Heavy Soil Tiller with Seat',
    description: 'Heavy-duty 15 HP water-cooled tiller with operator riding seat attachment and tipping trailer hitch. Excellent for deep dry soil furrowing and nursery bed preparation.',
    specifications: {
      'Subtype': '15 HP Heavy Soil Tiller with Seat',
      'Engine Power': '15 HP High Output',
      'Attachments': 'Driver Riding Seat & Furrower',
      'Blades': '20 Hardened High Carbon Blades',
      'Village Hub': 'Tekkalakote Market Road'
    },
    location: 'Tekkalakote, Bellary District',
    village: 'Tekkalakote',
    distance_from_bellary: '40 km from Bellary',
    units_available: 3,
    suitable_crops: 'Paddy, Groundnut, Cotton, Pulses',
    rental_price_per_day: 650,
    purchase_price: 225000,
    is_available_for_rent: true,
    is_available_for_purchase: true,
    image_url: "/images/equipment/power_tiller.jpg",
    owner_name: 'Kotresh Doddamani',
    owner_phone: '+91 99455 66778',
    owner_id: 2
  },
  {
    id: 13,
    name: 'KisanKraft 7HP Compact Inter-Row Power Weeder',
    category: 'Power tiller',
    equipment_subtype: 'Compact Inter-Row Power Weeder',
    description: 'Compact 7 HP petrol/diesel mini rotary weeder designed for inter-row de-weeding and soil aeration between cotton, chilli, and maize standing crops.',
    specifications: {
      'Subtype': 'Compact Inter-Row Power Weeder',
      'Engine Power': '7 HP 4-Stroke Engine',
      'Weeding Width': '350 - 550 mm Adjustable',
      'Weight': '72 kg Highly Portable',
      'Village Hub': 'Halakundi Village Center'
    },
    location: 'Halakundi, Bellary District',
    village: 'Halakundi',
    distance_from_bellary: '12 km from Bellary',
    units_available: 4,
    suitable_crops: 'Chilli, Cotton, Tomato, Vegetables',
    rental_price_per_day: 400,
    purchase_price: 68000,
    is_available_for_rent: true,
    is_available_for_purchase: true,
    image_url: "/images/equipment/mini_power_weeder.jpg",
    owner_name: 'Somappa Nayak',
    owner_phone: '+91 97422 33441',
    owner_id: 2
  },

  // ==========================================
  // 4. SEED DRILLS (3 Types)
  // ==========================================
  {
    id: 14,
    name: 'National Agro Zero-Till 9-Row Seed-Cum-Fertilizer Drill',
    category: 'Seed drill',
    equipment_subtype: '9-Row Zero-Till Seed Drill',
    description: 'Precision 9-row zero-till sowing machine. Seeds bengal gram, groundnut, and wheat straight into unplowed crop residue, cutting fuel costs by 60% in Moka dryland farming.',
    specifications: {
      'Subtype': '9-Row Zero-Till Seed Drill',
      'Working Rows': '9 Tyne Inverted-T Coulters',
      'Row Spacing': 'Adjustable 7-9 inches',
      'Fertilizer Box': '50 kg Stainless Steel Hopper',
      'Village Hub': 'Moka Raitha Samparka Kendra'
    },
    location: 'Moka, Bellary District',
    village: 'Moka',
    distance_from_bellary: '18 km from Bellary',
    units_available: 4,
    suitable_crops: 'Bengal Gram, Sunflower, Maize, Wheat',
    rental_price_per_day: 400,
    purchase_price: 82000,
    is_available_for_rent: true,
    is_available_for_purchase: true,
    image_url: "/images/equipment/monosem_planter.jpg",
    owner_name: 'Hampanna Badiger',
    owner_phone: '+91 97311 88990',
    owner_id: 2
  },
  {
    id: 15,
    name: 'Dasmesh Multi-Crop Precision Pneumatic Planter',
    category: 'Seed drill',
    equipment_subtype: 'Precision Multi-Crop Planter',
    description: 'Advanced pneumatic disc planter that dispenses exact single seeds at uniform spacing and depth. The gold standard for hybrid BT Cotton, maize, and sunflower sowing in Sirigeri.',
    specifications: {
      'Subtype': 'Precision Multi-Crop Planter',
      'Metering': 'Pneumatic Disc Singulation',
      'Rows': '6 Rows with Marker Arm',
      'Depth Control': 'Gauge Wheel 1-3 inches',
      'Village Hub': 'Sirigeri Gram Panchayat Cross'
    },
    location: 'Sirigeri, Bellary District',
    village: 'Sirigeri',
    distance_from_bellary: '36 km from Bellary',
    units_available: 2,
    suitable_crops: 'Cotton, Maize, Groundnut',
    rental_price_per_day: 500,
    purchase_price: 115000,
    is_available_for_rent: true,
    is_available_for_purchase: true,
    image_url: "/images/equipment/monosem_planter.jpg",
    owner_name: 'Nagaraj Swamy',
    owner_phone: '+91 98440 44556',
    owner_id: 2
  },
  {
    id: 16,
    name: 'Shakti 11-Tyne Broad Bed Furrow (BBF) Seed Planter',
    category: 'Seed drill',
    equipment_subtype: 'Broad Bed Furrow (BBF) Planter',
    description: 'Forms raised broad beds and drainage furrows while concurrently sowing seeds. Protects cotton and groundnut crops from root drowning during heavy Bellary monsoon rains.',
    specifications: {
      'Subtype': 'Broad Bed Furrow (BBF) Planter',
      'Tynes': '11 Heavy Tynes with Bed Shaper',
      'Bed Width': '120 cm Raised Bed',
      'Drainage': 'Dual Water Harvesting Furrows',
      'Village Hub': 'Bellary Rural Center'
    },
    location: 'Bellary Rural, Bellary District',
    village: 'Halakundi',
    distance_from_bellary: '8 km from Bellary',
    units_available: 2,
    suitable_crops: 'Cotton, Groundnut, Soybean',
    rental_price_per_day: 480,
    purchase_price: 98000,
    is_available_for_rent: true,
    is_available_for_purchase: true,
    image_url: "/images/equipment/monosem_planter.jpg",
    owner_name: 'Somappa Nayak',
    owner_phone: '+91 97422 33441',
    owner_id: 2
  },

  // ==========================================
  // 5. ROTAVATORS (3 Types)
  // ==========================================
  {
    id: 17,
    name: 'Shaktiman Semi Champion 7ft Heavy Duty Rotavator',
    category: 'Rotavator',
    equipment_subtype: '7-Foot Heavy Duty Rotavator',
    description: 'Heavy-duty 7-foot rotavator with 54 boron steel L-blades and multi-speed gearbox. Creates a super-fine seedbed in Sandur red loamy soils in a single pass.',
    specifications: {
      'Subtype': '7-Foot Heavy Duty Rotavator',
      'Working Width': '210 cm (7 Feet)',
      'Blades': '54 L-Type Boron Steel Blades',
      'Drive Type': 'Gear Drive with Multi-speed Box',
      'Village Hub': 'Sandur Mining Road Junction'
    },
    location: 'Sandur, Bellary District',
    village: 'Sandur',
    distance_from_bellary: '30 km from Bellary',
    units_available: 3,
    suitable_crops: 'Paddy, Sugarcane, Cotton, Maize',
    rental_price_per_day: 650,
    purchase_price: 128000,
    is_available_for_rent: true,
    is_available_for_purchase: true,
    image_url: "/images/equipment/rotavator.jpg",
    owner_name: 'Vijaykumar Kulkarni',
    owner_phone: '+91 94490 66771',
    owner_id: 2
  },
  {
    id: 18,
    name: 'Maschio Gaspardo Virat 6ft Waterproof Puddling Rotavator',
    category: 'Rotavator',
    equipment_subtype: '6-Foot Paddy Puddling Rotavator',
    description: 'Italian engineered heavy-duty 6ft rotavator with duo-cone mechanical waterproof seals. Highly durable for continuous paddy puddling in Halakundi village without water entering bearings.',
    specifications: {
      'Subtype': '6-Foot Paddy Puddling Rotavator',
      'Working Width': '185 cm (6 Feet)',
      'Blades': '42 C-Type Boron Blades',
      'Seals': 'Duo-Cone Waterproof Mud Seals',
      'Village Hub': 'Halakundi Village Center'
    },
    location: 'Halakundi, Bellary District',
    village: 'Halakundi',
    distance_from_bellary: '12 km from Bellary',
    units_available: 3,
    suitable_crops: 'Wetland Paddy, Chilli, Groundnut',
    rental_price_per_day: 600,
    purchase_price: 118000,
    is_available_for_rent: true,
    is_available_for_purchase: true,
    image_url: "/images/equipment/kuhn_rotavator.jpg",
    owner_name: 'Somappa Nayak',
    owner_phone: '+91 97422 33441',
    owner_id: 2
  },
  {
    id: 19,
    name: 'Fieldking 5ft Compact Orchard & Vegetable Rotavator',
    category: 'Rotavator',
    equipment_subtype: '5-Foot Compact Orchard Rotavator',
    description: 'Narrow 5-foot rotary tiller designed for small HP tractors (30-40 HP) working inside pomegranate, fig, and vineyard tree rows in Sandur.',
    specifications: {
      'Subtype': '5-Foot Compact Orchard Rotavator',
      'Working Width': '150 cm (5 Feet)',
      'Blades': '36 Blades Low Soil Drag',
      'Tractor Req': '30-40 HP Compatible',
      'Village Hub': 'Sandur Orchard Cooperative'
    },
    location: 'Sandur, Bellary District',
    village: 'Sandur',
    distance_from_bellary: '30 km from Bellary',
    units_available: 2,
    suitable_crops: 'Pomegranate, Grapes, Fig, Vegetables',
    rental_price_per_day: 500,
    purchase_price: 98000,
    is_available_for_rent: true,
    is_available_for_purchase: true,
    image_url: "/images/equipment/howard_rotavator.jpg",
    owner_name: 'Rajashekar Reddy',
    owner_phone: '+91 98800 99887',
    owner_id: 2
  },

  // ==========================================
  // 6. SPRAYERS (3 Types)
  // ==========================================
  {
    id: 20,
    name: 'Neptune BS-12 16-ft Horizontal Boom Field Sprayer',
    category: 'Sprayer',
    equipment_subtype: '16-Foot Motorized Boom Sprayer',
    description: 'High-speed 16-foot folding boom crop sprayer with 100-liter chemical tank and dual-diaphragm electric pump. Essential for Guntur-style intensive chilli and cotton pest control in Siruguppa.',
    specifications: {
      'Subtype': '16-Foot Motorized Boom Sprayer',
      'Tank Capacity': '100 Liters',
      'Boom Width': '16 Feet Foldable Wing',
      'Nozzles': '12 Brass Mist Cones',
      'Coverage': 'Up to 6 Acres / Hour',
      'Village Hub': 'Siruguppa Agro Center'
    },
    location: 'Siruguppa, Bellary District',
    village: 'Siruguppa',
    distance_from_bellary: '45 km from Bellary',
    units_available: 6,
    suitable_crops: 'Chilli, Cotton, Paddy, Tomato',
    rental_price_per_day: 350,
    purchase_price: 46000,
    is_available_for_rent: true,
    is_available_for_purchase: true,
    image_url: "/images/equipment/boom_sprayer.jpg",
    owner_name: 'Manjunath Gowda',
    owner_phone: '+91 98450 33445',
    owner_id: 2
  },
  {
    id: 21,
    name: 'ASPEE HTP 500-Liter Tractor-Mounted Power Sprayer',
    category: 'Sprayer',
    equipment_subtype: '500-Liter Tractor-Mounted HTP Sprayer',
    description: 'Large 500-liter poly-tank sprayer driven by tractor PTO with 50-meter heavy hose reel and twin spray guns. Covers high-canopy horticultural plantations and large chilli holdings in Kampli.',
    specifications: {
      'Subtype': '500-Liter Tractor-Mounted HTP Sprayer',
      'Tank Capacity': '500 Liters Polyethylene',
      'Pressure Pump': 'Triple Piston HTP 35 kg/cm2',
      'Hose Reel': '50 Meters Heavy Braided',
      'Village Hub': 'Kampli River Road'
    },
    location: 'Kampli, Bellary District',
    village: 'Kampli',
    distance_from_bellary: '32 km from Bellary',
    units_available: 4,
    suitable_crops: 'Chilli, Banana, Cotton, Pomegranate',
    rental_price_per_day: 450,
    purchase_price: 78000,
    is_available_for_rent: true,
    is_available_for_purchase: true,
    image_url: "/images/equipment/tractor_mounted_sprayer.jpg",
    owner_name: 'Shivakumar Meti',
    owner_phone: '+91 99160 55443',
    owner_id: 2
  },
  {
    id: 22,
    name: 'Mitra Bullet Orchard Mist Spray Gun 200L Unit',
    category: 'Sprayer',
    equipment_subtype: 'Orchard High-Pressure Mist Gun',
    description: 'Specialized turbo air-assisted mist sprayer with ceramic high-pressure nozzle gun for deep penetration into dense fruit tree canopies and vegetable pergolas.',
    specifications: {
      'Subtype': 'Orchard High-Pressure Mist Gun',
      'Tank Capacity': '200 Liters',
      'Spray Reach': 'Up to 25 Feet Vertical Throw',
      'Pressure': '40 Bar High Atomization',
      'Village Hub': 'Sandur Orchard Cooperative'
    },
    location: 'Sandur, Bellary District',
    village: 'Sandur',
    distance_from_bellary: '30 km from Bellary',
    units_available: 2,
    suitable_crops: 'Pomegranate, Grapes, Fig, Mango',
    rental_price_per_day: 400,
    purchase_price: 62000,
    is_available_for_rent: true,
    is_available_for_purchase: true,
    image_url: "/images/equipment/orchard_mist_sprayer.jpg",
    owner_name: 'Rajashekar Reddy',
    owner_phone: '+91 98800 99887',
    owner_id: 2
  },

  // ==========================================
  // 7. WATER PUMPS (3 Types)
  // ==========================================
  {
    id: 23,
    name: 'Kirloskar 5HP High-Head Diesel Irrigation Pump',
    category: 'Water pump',
    equipment_subtype: '5 HP High-Head Diesel Pump',
    description: 'Portable 5 HP self-priming 4-stroke diesel engine coupled to a high-volume centrifugal pump. Critical for canal and borewell lifting during summer water shortages in Kudligi dry belt.',
    specifications: {
      'Subtype': '5 HP High-Head Diesel Pump',
      'Engine': '5 HP Kirloskar Diesel Engine',
      'Suction x Delivery': '3 x 3 inches (80 x 80 mm)',
      'Discharge Rate': '60,000 Liters / Hour',
      'Head': '18 - 28 Meters High Lift',
      'Village Hub': 'Kudligi Taluk APMC'
    },
    location: 'Kudligi, Bellary District',
    village: 'Kudligi',
    distance_from_bellary: '65 km from Bellary',
    units_available: 8,
    suitable_crops: 'Groundnut, Sunflower, Maize, Cotton',
    rental_price_per_day: 300,
    purchase_price: 38500,
    is_available_for_rent: true,
    is_available_for_purchase: true,
    image_url: "/images/equipment/borewell_water_pump.jpg",
    owner_name: 'Devendrappa',
    owner_phone: '+91 94489 33221',
    owner_id: 2
  },
  {
    id: 24,
    name: 'CRI 7.5HP High-Discharge River Canal Lifting Pump',
    category: 'Water pump',
    equipment_subtype: '7.5 HP High-Discharge Canal Lift Pump',
    description: 'Heavy-duty 7.5 HP high-discharge pump set built for continuous lifting from the Tungabhadra river and major irrigation canals to elevate water to distant hillside fields.',
    specifications: {
      'Subtype': '7.5 HP High-Discharge Canal Lift Pump',
      'Engine': '7.5 HP Heavy Diesel Water Cooled',
      'Suction x Delivery': '4 x 4 inches (100 x 100 mm)',
      'Discharge Rate': '1,10,000 Liters / Hour',
      'Village Hub': 'Kampli Riverbed Pumping Station'
    },
    location: 'Kampli, Bellary District',
    village: 'Kampli',
    distance_from_bellary: '32 km from Bellary',
    units_available: 3,
    suitable_crops: 'Paddy, Sugarcane, Banana',
    rental_price_per_day: 450,
    purchase_price: 64000,
    is_available_for_rent: true,
    is_available_for_purchase: true,
    image_url: "/images/equipment/borewell_water_pump.jpg",
    owner_name: 'Veerabhadrappa',
    owner_phone: '+91 99001 22334',
    owner_id: 2
  },
  {
    id: 25,
    name: 'Honda 3.5HP Lightweight Portable Wheelbarrow Water Pump',
    category: 'Water pump',
    equipment_subtype: '3.5 HP Portable Wheelbarrow Pump',
    description: 'Ultra-portable 3.5 HP OHV petrol/kerosene pump mounted on a two-wheeled wheelbarrow trolley. Can be pushed by one person directly to open well bunds or farm trenches.',
    specifications: {
      'Subtype': '3.5 HP Portable Wheelbarrow Pump',
      'Engine': '3.5 HP Honda 4-Stroke OHV',
      'Weight': '28 kg Ultra-Portable Frame',
      'Discharge Rate': '35,000 Liters / Hour',
      'Village Hub': 'Moka Village Nursery'
    },
    location: 'Moka, Bellary District',
    village: 'Moka',
    distance_from_bellary: '18 km from Bellary',
    units_available: 4,
    suitable_crops: 'Vegetables, Chilli Nursery, Drip Backup',
    rental_price_per_day: 250,
    purchase_price: 29500,
    is_available_for_rent: true,
    is_available_for_purchase: true,
    image_url: "/images/equipment/borewell_water_pump.jpg",
    owner_name: 'Hampanna Badiger',
    owner_phone: '+91 97311 88990',
    owner_id: 2
  }
];
