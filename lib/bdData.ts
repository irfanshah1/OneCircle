// Reference data used to power the searchable dropdowns for
// school / college / university / current city / hometown fields.
// These are suggestion lists, not a hard whitelist — the combobox still
// lets people type a value that isn't in the list (see SearchableSelect).

// All 64 districts (zila) of Bangladesh, grouped by division for easier scanning.
export const BD_DISTRICTS: string[] = [
  // Dhaka Division
  'Dhaka', 'Faridpur', 'Gazipur', 'Gopalganj', 'Kishoreganj', 'Madaripur',
  'Manikganj', 'Munshiganj', 'Narayanganj', 'Narsingdi', 'Rajbari', 'Shariatpur', 'Tangail',
  // Chattogram Division
  'Bandarban', 'Brahmanbaria', 'Chandpur', 'Chattogram', "Cox's Bazar", 'Cumilla',
  'Feni', 'Khagrachhari', 'Lakshmipur', 'Noakhali', 'Rangamati',
  // Rajshahi Division
  'Bogura', 'Joypurhat', 'Naogaon', 'Natore', 'Chapainawabganj', 'Pabna', 'Rajshahi', 'Sirajganj',
  // Khulna Division
  'Bagerhat', 'Chuadanga', 'Jashore', 'Jhenaidah', 'Khulna', 'Kushtia',
  'Magura', 'Meherpur', 'Narail', 'Satkhira',
  // Barishal Division
  'Barguna', 'Barishal', 'Bhola', 'Jhalokati', 'Patuakhali', 'Pirojpur',
  // Sylhet Division
  'Habiganj', 'Moulvibazar', 'Sunamganj', 'Sylhet',
  // Rangpur Division
  'Dinajpur', 'Gaibandha', 'Kurigram', 'Lalmonirhat', 'Nilphamari',
  'Panchagarh', 'Rangpur', 'Thakurgaon',
  // Mymensingh Division
  'Jamalpur', 'Mymensingh', 'Netrokona', 'Sherpur',
];

// Well-known schools (primary/secondary), heavily weighted towards Dhaka,
// plus notable schools in other major cities.
export const BD_SCHOOLS: string[] = [
  // Dhaka
  'Viqarunnisa Noon School and College',
  'Motijheel Government Boys High School',
  'Motijheel Ideal School and College',
  'Dhaka Residential Model College',
  'Adamjee Cantonment College School',
  'Rajuk Uttara Model College School',
  'Bangladesh International School and College',
  'St. Joseph Higher Secondary School',
  'Notre Dame College School Section',
  'Holy Cross Girls High School',
  'Government Laboratory High School',
  'Ideal School and College, Motijheel',
  'Mirpur Cantonment Public School and College',
  'Dhaka Cantonment Public School and College',
  'Cantonment English School and College, Dhaka',
  'Sunbeams School',
  'Scholastica School',
  'Mastermind School',
  'International School Dhaka',
  'American International School Dhaka (AISD)',
  'Sir John Wilson School',
  'Willes Little Flower School',
  'Udayan School',
  'Monipur High School',
  'Shaheed Bir Uttam Lt. Anwar Girls\' College School Section',
  'Government Science College',
  'Uttara High School',
  'Banani Bidyaniketan School and College',
  'South Point School',
  'Green Herald International School',
  'Maple Leaf International School',
  'Oxford International School',
  'Baishakhi High School',
  'Ideal School and College, Mirpur',
  'Rifles Public School and College',
  'Milestone College',
  'New Model High School',
  'National Ideal School',
  'Gulshan Model High School and College',
  'City College School Section, Dhaka',
  // Chattogram
  'Chittagong Collegiate School',
  'Nasirabad Government High School',
  'Chittagong Government Muslim High School',
  'Chittagong Grammar School',
  'Chattogram Cantonment Public School and College',
  'Sunshine Grammar School',
  // Cumilla
  'Comilla Zilla School',
  'Comilla Victoria Government College School',
  // Sylhet
  'Sylhet Government Pilot High School',
  'Blue Bird Academy School Section',
  'Scholarshome',
  // Rajshahi
  'Rajshahi Collegiate School',
  'Rajshahi Government High School',
  // Khulna
  'Khulna Zilla School',
  'St. Joseph\'s Girls\' High School, Khulna',
  // Barishal
  'Barisal Zilla School',
  // Rangpur
  'Rangpur Zilla School',
  'Carmichael College School Section',
  // Mymensingh
  'Mymensingh Zilla School',
  // Cantonment / countrywide chains
  'Cantonment Public School and College, Saidpur',
  'Cantonment Public School and College, Jessore',
  'Cantonment Public School and College, Bogura',
  'Cantonment Public School and College, Rangpur',
];

// Well-known colleges (HSC / intermediate level), heavily weighted towards Dhaka.
export const BD_COLLEGES: string[] = [
  // Dhaka
  'Notre Dame College, Dhaka',
  'Dhaka College',
  'Dhaka City College',
  'Dhaka Residential Model College',
  'Adamjee Cantonment College',
  'BAF Shaheen College Kurmitola',
  'BAF Shaheen College Dhaka',
  'Rajuk Uttara Model College',
  'Viqarunnisa Noon School and College',
  'Ideal College, Motijheel',
  'Ideal College, Boardbazar',
  'Government Science College',
  'Government Shaheed Suhrawardy College',
  'Bir Shreshtha Munshi Abdur Rouf Public College',
  'Mirpur Cantonment Public School and College',
  'Dhaka Cantonment Public School and College',
  'Cantonment College, Dhaka',
  'Holy Cross College',
  'Eden Mohila College',
  'Kabi Nazrul Government College',
  'Government Bangla College',
  'Milestone College',
  'South Point School and College',
  'City College, Dhaka',
  'Mohammadpur Preparatory School and College',
  'Shaheed Bir Uttam Lt. Anwar Girls\' College',
  'Birshreshtha Noor Mohammad Public College',
  'Gulshan Commerce College',
  'Bangladesh International Tutorial',
  'Sadhinota College',
  // Chattogram
  'Chittagong College',
  'Government Hazi Mohammad Mohsin College',
  'Government City College, Chattogram',
  'Chittagong Commerce College',
  'Chattogram Cantonment Public School and College',
  // Cumilla
  'Comilla Victoria Government College',
  'Cumilla Cantonment Public School and College',
  // Sylhet
  'Government Alia Madrasah, Sylhet',
  'Murari Chand College',
  'Sylhet Government College',
  // Rajshahi
  'Rajshahi College',
  'Government Edward College',
  'Rajshahi Cantonment Public School and College',
  // Khulna
  'Government Sundarban Adarsha College',
  'Khulna Public College',
  'BL College, Khulna',
  // Barishal
  'Barisal Cadet College',
  'Brajamohan College',
  // Rangpur
  'Carmichael College',
  'Rangpur Cantonment Public School and College',
  // Mymensingh
  'Ananda Mohan College',
  // Cadet colleges (nationwide, boarding)
  'Faujdarhat Cadet College',
  'Jhenaidah Cadet College',
  'Mirzapur Cadet College',
  'Rangpur Cadet College',
  'Sylhet Cadet College',
  'Comilla Cadet College',
  'Rajshahi Cadet College',
  'Barisal Cadet College',
  'Feni Girls\' Cadet College',
  'Joypurhat Girls\' Cadet College',
];

// Well-known universities and higher-education institutions, with a strong
// Dhaka focus plus the major public universities nationwide.
export const BD_UNIVERSITIES: string[] = [
  // Dhaka - public
  'University of Dhaka',
  'Bangladesh University of Engineering and Technology (BUET)',
  'Jahangirnagar University',
  'Jagannath University',
  'Bangladesh Agricultural University',
  'Bangabandhu Sheikh Mujibur Rahman Agricultural University',
  'Islamic University, Bangladesh',
  'National University, Bangladesh',
  'Bangladesh Open University',
  'Sher-e-Bangla Agricultural University',
  'Dhaka University of Engineering and Technology, Gazipur (DUET)',
  'Military Institute of Science and Technology (MIST)',
  'Bangabandhu Sheikh Mujib Medical University (BSMMU)',
  'Dhaka Medical College',
  'Sir Salimullah Medical College',
  'Bangladesh University of Textiles (BUTEX)',
  'Bangladesh University of Professionals (BUP)',
  'Bangladesh University of Health Sciences',
  'Rajendra College',
  // Dhaka - private
  'North South University',
  'BRAC University',
  'Independent University, Bangladesh (IUB)',
  'American International University-Bangladesh (AIUB)',
  'East West University',
  'United International University (UIU)',
  'Ahsanullah University of Science and Technology (AUST)',
  'University of Liberal Arts Bangladesh (ULAB)',
  'Daffodil International University',
  'Southeast University',
  'Green University of Bangladesh',
  'Presidency University',
  'Stamford University Bangladesh',
  'World University of Bangladesh',
  'University of Asia Pacific',
  'International University of Business Agriculture and Technology (IUBAT)',
  'Bangladesh University of Business and Technology (BUBT)',
  'Northern University Bangladesh',
  'Primeasia University',
  'City University',
  'Manarat International University',
  'ASA University Bangladesh',
  'Central Women\'s University',
  'University of Development Alternative (UODA)',
  'IBAIS University',
  'State University of Bangladesh',
  'Uttara University',
  'Victoria University of Bangladesh',
  'Bangladesh Islami University',
  'Gono Bishwabidyalay',
  'Institute of Business Administration, University of Dhaka (IBA-DU)',
  // Chattogram
  'University of Chittagong',
  'Chittagong University of Engineering and Technology (CUET)',
  'Chittagong Medical College',
  'International Islamic University Chittagong',
  'Premier University, Chattogram',
  'BGC Trust University Bangladesh',
  'University of Science and Technology Chittagong',
  'Port City International University',
  // Rajshahi
  'University of Rajshahi',
  'Rajshahi University of Engineering and Technology (RUET)',
  'Rajshahi Medical College',
  'Varendra University',
  // Khulna
  'Khulna University',
  'Khulna University of Engineering and Technology (KUET)',
  'Khulna Medical College',
  // Sylhet
  'Shahjalal University of Science and Technology (SUST)',
  'Sylhet Agricultural University',
  'Sylhet MAG Osmani Medical College',
  'Leading University, Sylhet',
  'Metropolitan University, Sylhet',
  // Barishal
  'University of Barishal',
  'Sher-e-Bangla Medical College',
  'Barishal Government Veterinary College',
  // Rangpur
  'Begum Rokeya University, Rangpur',
  'Rangpur Medical College',
  'Hajee Mohammad Danesh Science and Technology University',
  // Mymensingh
  'Bangladesh Agricultural University, Mymensingh',
  'Mymensingh Medical College',
  'Jatiya Kabi Kazi Nazrul Islam University',
  // Gazipur / Savar / others
  'Gazipur Digital University',
  'Bangabandhu Sheikh Mujibur Rahman Science and Technology University, Gopalganj',
  'Comilla University',
  'Noakhali Science and Technology University',
  'Jashore University of Science and Technology',
  'Patuakhali Science and Technology University',
  'Pabna University of Science and Technology',
  'Bangladesh University',
];
