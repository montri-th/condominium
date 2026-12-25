/**
 * Condominium · English words (citymeter-shell, js/shell/i18n.js), keyed by the Thai the page shows. A draft translation
 * from the Thai source, not yet reviewed; the page says so. This dictionary covers the static text of index.html and
 * the titles of its controls (js/navigation.js): tests/lang-en.test.js reads both and fails on a string without an
 * entry. The text the page builds from data is written in the page's language where it is built (js/words.js) and is
 * not here; names without an English source stay Thai (js/lang.js).
 * Terms: แห่ง = condominium (one record of the list) · ค่ากลาง = median · ระดับบน = upper level · ระดับบนสุด = top tier ·
 * รายการ = record (one record id of the appraisal list — never a project or a surveyed building) · บัญชีราคาประเมิน
 * = the appraisal list (the Treasury Department's official appraisal prices of condominium units) · ทะเบียนวิจัย = the
 * research register · ผ่านเกณฑ์นับ = passes the count rule · รอตรวจ = waits for a check · จุดอ้างอิง = reference point ·
 * ตำแหน่งยังไม่ยืนยัน = position not verified · ราคาประเมิน = appraisal price (never a market price) · เขต / อำเภอ =
 * district · แขวง / ตำบล = subdistrict · จังหวัด = province.
 */
export default {
  exact: {
    // Page and header
    'ราคาประเมินคอนโดสูงต่ำที่ไหน และที่ใดมีกลุ่มราคาสูงซ่อนอยู่ใต้ค่ากลาง': 'Where are condominium appraisal prices high or low, and where does a low median hide an expensive group?',
    'ราคาประเมินคอนโดสูงต่ำที่ไหน และพื้นที่ใดมีกลุ่มราคาสูงซ่อนอยู่ใต้ค่ากลาง — แผนที่ 3 มิติพร้อมราคาทีละชั้น': 'Where are condominium appraisal prices high or low, and where does a low median hide an expensive group? A 3D map with prices floor by floor',
    'ราคาประเมินคอนโดสูงต่ำที่ไหน และพื้นที่ใดมีกลุ่มราคาสูงซ่อนอยู่ใต้ค่ากลาง — แผนที่ 3 มิติจากบัญชีราคาประเมินห้องชุดของกรมธนารักษ์ รายจังหวัด เขตหรืออำเภอ และรายอาคาร พร้อมราคาทีละชั้น เทียบด้วยสเกลราคาเดียวทั้งประเทศ': 'Where are condominium appraisal prices high or low, and where does a low median hide an expensive group? A 3D map of the Treasury Department’s appraisal price list for condominium units by province, district and building, with prices floor by floor on one price scale for the country',
    'เว็บ Condominium': 'Condominium site',
    'กำลังโหลดข้อมูล': 'Loading the data',
    'กำลังอ่านข้อมูลอาคารชุดและขอบเขตจังหวัด': 'Reading the condominium data and province boundaries',
    'หน้านี้ต้องใช้ JavaScript เพื่ออ่านข้อมูลและแสดงแผนที่ กรุณาเปิด JavaScript แล้วลองใหม่ หรือเปิดลิงก์เว็บสาธารณะด้านบน': 'This page needs JavaScript to read the data and draw the map. Turn JavaScript on and try again, or open the public link above.',
    'เปิดวิธีใช้': 'Open help',
    'ข้อมูล': 'Data',
    'เปิดแผงข้อมูลและตัวกรอง': 'Open the data panel and filters',
    'กลับไปแผนที่': 'Back to the map',
    'กลับไปหน้าก่อน': 'Back to the previous view',
    'ขยายแผ่นข้อมูล': 'Open the sheet',
    'กลับ': 'Back',
    // Map and toolbar
    'แผนที่ราคาประเมินคอนโด รายจังหวัด อำเภอ และอาคาร': 'Map of condominium appraisal prices by province, district and building',
    'ปรับแผนที่ให้เห็นสิ่งที่เลือกทั้งหมด': 'Fit the map to the whole selection',
    'สิ่งที่แผนที่แสดงต่อพื้นที่': 'What the map shows for each area',
    'ราคาประเมิน บาท/ตร.ม.': 'Appraisal price, baht/sq m',
    'เครื่องมือแผนที่': 'Map tools',
    'ดูทั้งหมด': 'View all',
    'ทั้งประเทศ': 'Whole country',
    'ดูทั้งประเทศ ทุกจังหวัดเท่ากัน': 'View the whole country, every province alike',
    'จังหวัด': 'Provinces',
    'แสดงหรือซ่อนสีและขอบจังหวัด': 'Show or hide province colours and outlines',
    'สลับ 3 มิติ / 2 มิติ': 'Switch between 3D and 2D',
    'ข้อค้นพบแรก': 'First finding',
    'คำอธิบายแผนที่': 'Map legend',
    'การใช้': 'Use',
    // Chart tray and table
    'ระดับราคา': 'Price tiers',
    'เปรียบเทียบจังหวัดตามสิ่งที่แผนที่แสดง': 'Compare provinces by what the map shows',
    'ดูว่าคอนโดของแต่ละพื้นที่อยู่ระดับราคาใดของประเทศ': 'See which of the country’s price tiers each area’s condominiums are in',
    'เปรียบเทียบเขตและอำเภอตามสิ่งที่แผนที่แสดง': 'Compare districts by what the map shows',
    'เรียงจากราคาสูง · กดชื่อเพื่อดูราคาทีละชั้น หรือกดเขต·อำเภอ · ราคาประเมินเป็นราคาทางราชการ ไม่ใช่ราคาตลาด': 'Highest price first · select a name to read its price floor by floor, or a district · an appraisal price is an official price, not a market price',
    'ค่ากลาง (บาท/ตร.ม.)': 'Median (baht/sq m)',
    'ต่ำสุด–สูงสุด': 'Lowest–highest',
    'งวดที่มีผล': 'Round effective',
    'ชั้นบนสุด': 'Top floor',
    'ห้องชุด': 'Units',
    'เปรียบเทียบ': 'Compare',
    'เปิดกราฟ': 'Open charts',
    'เปิดหรือย่อกราฟเปรียบเทียบ': 'Open or close the comparison charts',
    'รายการ': 'Records',
    'เปิดตารางรายการตามตัวกรอง': 'Open the table of records under the filters',
    'มุมมองกราฟ': 'Chart views',
    'เขต·อำเภอ': 'Districts',
    'เปรียบเทียบตามการใช้ที่บัญชีระบุ': 'Compare by the use the list states',
    'รายการตามตัวกรอง': 'Records under the filters',
    'ปิดตาราง': 'Close the table',
    'ปิดตารางและกลับไปแผนที่': 'Close the table and go back to the map',
    'รายการ / สถานะ': 'Record / status',
    'เขต·อำเภอ / จังหวัด': 'District / province',
    'ก่อนหน้า': 'Previous',
    'ถัดไป': 'Next',
    'ดูหน้าก่อนหน้าของตาราง': 'Previous page of the table',
    'ดูหน้าถัดไปของตาราง': 'Next page of the table',
    // Panel and filters
    'เส้นทางพื้นที่: ประเทศไทย › จังหวัด › เขต/อำเภอ': 'Area path: Thailand › province › district',
    'ค้นหาชื่ออาคารชุด แขวง ตำบล อำเภอ หรือจังหวัด': 'Search a condominium name, a subdistrict, a district or a province',
    'ตัวกรอง': 'Filters',
    'สถานะตามทะเบียนวิจัย': 'Status in the research register',
    'ทุกสถานะ': 'Every status',
    'ดูเฉพาะรายการสถานะนี้': 'Show the records of this status only',
    'การใช้ตามบัญชี': 'Use as the list states it',
    'ทุกการใช้': 'Every use',
    'ดูเฉพาะรายการที่บัญชีระบุการใช้นี้': 'Show the records the list states this use for',
    'ทุกจังหวัด': 'Every province',
    'กรองตามจังหวัด': 'Filter by province',
    // Help dialog
    'อ่านระดับราคาที่อยู่อาศัยจากราคาประเมินห้องชุดของกรมธนารักษ์ ตั้งแต่ทั้งประเทศ จังหวัด อำเภอ จนถึงราคาทีละชั้นของอาคาร — กดจังหวัด อำเภอ หมุด อาคารสี หรือชื่อคอนโด': 'Read the price level of homes from the Treasury Department’s appraisal prices of condominium units, from the whole country, a province and a district down to a building floor by floor — select a province, a district, a mark, a coloured building or a condominium’s name',
    'สีราคา': 'Price colours',
    'สีเดียวใช้ทั้งประเทศ ทั้งพื้นที่ หมุด รายการ ชั้น และอาคาร · อ่อน = ถูก เข้ม = แพง · ขีดบนแถบสีคือราคาที่คอนโด 10 25 50 75 90 และ 99% ของประเทศไม่เกิน': 'One scale for the whole country: areas, marks, lists, floors and buildings · pale = cheap, dark = expensive · the ticks are the prices that 10, 25, 50, 75, 90 and 99% of the country’s condominiums do not exceed',
    'เลือกสิ่งที่แผนที่แสดง': 'Choose what the map shows',
    'ค่ากลาง = ค่ากลางของค่ากลางแต่ละแห่ง · ระดับบน = คอนโด 9 ใน 10 แห่งมีราคาสูงสุดไม่เกินนี้ · คอนโดระดับบน = จำนวนแห่งที่มีห้องราคาใน 10% บนสุดของประเทศ · จำนวนรายการ': 'Median = the median of each condominium’s own median · Upper level = the highest price in 9 of 10 condominiums is at or below this · Top condominiums = how many hold a unit priced in the country’s top 10% · Records',
    'อ่านให้พ้นค่าเฉลี่ย': 'Read beyond the average',
    'ดูแถบ 5 ระดับราคาและคู่ค่ากลางกับระดับบน · “พื้นที่ที่ค่ากลางซ่อนกลุ่มบน” คือที่ที่ค่ากลางต่ำกว่าประเทศ แต่มีห้องระดับบนสุด': 'Look at the bar of five price tiers and at the median beside the upper level · “Areas whose median hides an upper group” have a median below the country’s, yet hold top-tier units',
    'ราคาทีละชั้น': 'Price floor by floor',
    'เปิดคอนโดหนึ่งแห่งจะเห็นภาพตัดขวาง ชั้นบนสุดอยู่บน ราคาอยู่บนทุกชั้น · ชั้นเดียวกันขึ้นสีบนอาคาร 3 มิติ กดได้ทั้งสองทาง · แถบสีเทา = บัญชีไม่ให้ราคา': 'Open a condominium to see its section, the top floor first and the price on every floor · the same floors are coloured on the 3D building, and a press works both ways · a grey slab = the list gives no price',
    'หมุดกับอาคาร': 'Marks and buildings',
    'จุดทึบ = อยู่บนอาคารที่จับคู่ได้จากชื่อ หรือจากตำแหน่ง ขนาด และจำนวนชั้น (ตรงราว 9 ใน 10 แห่ง) · วงกลวง = จุดอ้างอิงของบัญชี ตำแหน่งยังไม่ยืนยัน · ตัวเลขในวง = หลายรายการใช้จุดเดียวกัน': 'A solid mark = on the building matched by name, or by position, size and number of floors (right in about 9 of 10) · an open ring = the list’s reference point, position not verified · a number in the ring = several records share the point',
    'ราคาบอกอะไร': 'What a price says',
    'ราคาประเมินของรัฐ ใช้แทนระดับราคาที่อยู่อาศัย ไม่ใช่รายได้ของผู้อยู่ และไม่ใช่ราคาตลาด · ประโยคที่มีป้าย “อนุมาน” คือข้อสรุปที่หน้านี้คำนวณเอง': 'The government’s appraisal price stands for the price level of the homes, not for what the residents earn, and it is not a market price · a sentence marked “Inference” is a conclusion this page computes itself',
    'รายการและสถานะ': 'Records and status',
    '1 แห่ง = 1 รายการในบัญชีราคาประเมิน โครงการใหญ่อาจมีหลายรายการ · แสดงทุกรายการ รวมรายการที่รอตรวจ และบอกจำนวนที่ผ่านเกณฑ์นับของทะเบียนวิจัยคู่กันเสมอ': 'One condominium here is one record of the appraisal list; a large project may have several · every record is shown, those that wait for a check included, and the number that pass the research register’s count rule always stands beside it',
    'บริบทพื้นที่': 'Area context',
    'อาคารชุดจดทะเบียนของกรมที่ดิน และคนในทะเบียนรายเดือน เป็นบริบทของพื้นที่ ไม่ใช่ตัวเลขของรายการในหน้านี้ · ปีที่ยังไม่ครบไม่นำไปเทียบกับปีเต็ม': 'Condominiums registered with the Department of Lands and people in the civil register by month are context for the area, not figures about the records of this page · a year that is not over is not compared with full years',
    'ค้นหา กราฟ ตาราง': 'Search, charts, table',
    'ค้นหาชื่ออาคารชุด แขวง ตำบล อำเภอ หรือจังหวัด · “เปิดกราฟ” เทียบจังหวัด ระดับราคา อำเภอ และการใช้ · “รายการ” เปิดตาราง': 'Search a condominium name, a subdistrict, a district or a province · “Open charts” compares provinces, price tiers, districts and uses · “Records” opens the table',
    'Tab ไปยังปุ่ม · ลูกศรขึ้นลงอ่านราคาทีละชั้น สลับแท็บกราฟ และอ่านค่าในกราฟแนวโน้ม · Enter เลือก · Escape ปิด': 'Tab moves between controls · the arrow keys read the price floor by floor, switch chart tabs and read the values of a trend chart · Enter selects · Escape closes',
  },
  patterns: [],
};
