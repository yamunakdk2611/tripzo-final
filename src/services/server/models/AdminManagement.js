import pool from "../db.js";
import HttpError from "../utils/HttpError.js";
import createSlug, { buildUniqueSlug } from "../utils/createSlug.js";

const intId = (v) => /^\d+$/.test(String(v)) && Number(v) > 0 ? Number(v) : null;
const requiredText = (v, max, label) => {
  const value = String(v ?? "").trim();
  if (!value || value.length > max) throw new HttpError(400, `${label} is required and must be at most ${max} characters.`);
  return value;
};
const flag = (v) => v === true || v === 1 || v === "1" || v === "active" ? 1 : 0;

/** An http(s) address, or a picture that ships with the site under /images/. */
export function isImageAddress(value) {
  const text = String(value);
  if (/^\/images\/[\w./-]+$/.test(text)) return !text.includes("..");
  try { return ["http:", "https:"].includes(new URL(text).protocol); } catch { return false; }
}

const AdminManagement = {
  async audit(adminId, req, action, entity, id, description) {
    await pool.execute(
      `INSERT INTO admin_audit_logs (admin_user_id, action, entity_type, entity_id, description, ip_address, user_agent)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [adminId, action, entity, id == null ? null : String(id), String(description).slice(0, 500), req.ip || null, String(req.get("user-agent") || "").slice(0, 500) || null],
    );
  },

  async dashboard() {
    const pairs = await Promise.all([
      pool.query(`SELECT
        (SELECT COUNT(*) FROM users) totalUsers,
        (SELECT COUNT(*) FROM users WHERE account_status='active') activeUsers,
        (SELECT COUNT(*) FROM flight_schedules) totalFlights,
        (SELECT COUNT(*) FROM flight_schedules WHERE schedule_status='scheduled') scheduledFlights,
        (SELECT COUNT(*) FROM flight_schedules WHERE schedule_status='cancelled') cancelledFlights,
        (SELECT COUNT(*) FROM bookings) totalBookings,
        (SELECT COUNT(*) FROM bookings WHERE booking_status='CONFIRMED') confirmedBookings,
        (SELECT COUNT(*) FROM bookings WHERE booking_status='CANCELLED') cancelledBookings,
        (SELECT COUNT(*) FROM hotels) totalHotels,
        (SELECT COUNT(*) FROM hotel_rooms) totalRooms,
        (SELECT COALESCE(SUM(amount),0) FROM demo_payments WHERE payment_status='SUCCESS') totalRevenue,
        (SELECT COUNT(*) FROM demo_payments WHERE payment_status='SUCCESS') successfulPayments,
        (SELECT COUNT(*) FROM demo_payments WHERE payment_status='PENDING') pendingPayments,
        (SELECT COUNT(*) FROM hotel_reservations) hotelReservations,
        (SELECT COUNT(*) FROM taxi_bookings) taxiBookings,
        (SELECT COUNT(*) FROM bus_bookings) busBookings,
        (SELECT COALESCE(SUM(amount),0) FROM service_payments WHERE payment_status='SUCCESS') serviceRevenue`),
      pool.execute(`SELECT b.booking_reference AS reference,b.booking_status AS status,b.total_amount AS totalAmount,b.currency,b.created_at AS createdAt FROM bookings b ORDER BY b.created_at DESC LIMIT 5`),
      pool.execute(`SELECT id,full_name AS fullName,email,role,account_status AS accountStatus,created_at AS createdAt FROM users ORDER BY created_at DESC LIMIT 5`),
      pool.execute(`SELECT fs.id,fs.flight_number AS flightNumber,dep.iata_code AS fromCode,arr.iata_code AS toCode,fs.departure_at AS departureAt FROM flight_schedules fs JOIN airports dep ON dep.id=fs.departure_airport_id JOIN airports arr ON arr.id=fs.arrival_airport_id WHERE fs.schedule_status='scheduled' AND fs.departure_at>=NOW() ORDER BY fs.departure_at LIMIT 5`),
      pool.execute(`SELECT dep.iata_code AS fromCode,arr.iata_code AS toCode,COUNT(*) AS bookings FROM bookings b JOIN flight_schedules fs ON fs.id=b.flight_schedule_id JOIN airports dep ON dep.id=fs.departure_airport_id JOIN airports arr ON arr.id=fs.arrival_airport_id GROUP BY dep.iata_code,arr.iata_code ORDER BY bookings DESC LIMIT 5`),
    ]);
    const stats = pairs[0][0][0];
    const counts=Object.fromEntries(Object.entries(stats).map(([k,v])=>[k,Number(v)]));
    return { ...counts, flights:counts.scheduledFlights, bookings:counts.totalBookings, users:counts.totalUsers, revenue:counts.totalRevenue+counts.serviceRevenue, currency:"NPR", recentBookings:pairs[1][0].map(x=>({...x,totalAmount:Number(x.totalAmount)})), recentUsers:pairs[2][0], upcomingFlights:pairs[3][0], popularRoutes:pairs[4][0] };
  },

  async listAirlines() { const [r]=await pool.execute("SELECT id,airline_name AS name,iata_code AS code,icao_code AS icaoCode,country,logo_url AS logoUrl,is_active AS active FROM airlines ORDER BY airline_name"); return r; },
  async getAirline(id) { const [r]=await pool.execute("SELECT id,airline_name AS name,iata_code AS code,icao_code AS icaoCode,country,logo_url AS logoUrl,is_active AS active FROM airlines WHERE id=?",[id]); if(!r.length) throw new HttpError(404,"Airline not found."); return r[0]; },
  async saveAirline(input,id=null) {
    const name=requiredText(input.name,150,"Airline name"), code=requiredText(input.code,2,"IATA code").toUpperCase(), icao=String(input.icaoCode||"").trim().toUpperCase()||null, country=String(input.country||"").trim()||null, logoUrl=String(input.logoUrl||"").trim()||null;
    if(logoUrl&&(logoUrl.length>500||!(/^https:\/\/[^\s]+$/.test(logoUrl)||(/^\/images\/[\w./-]+$/.test(logoUrl)&&!logoUrl.includes(".."))))) throw new HttpError(400,"The logo must be an https:// address or a /images/ path.");
    if(!/^[A-Z0-9]{2}$/.test(code)|| (icao&&!/^[A-Z0-9]{3}$/.test(icao))) throw new HttpError(400,"Enter a valid two-character IATA code and optional three-character ICAO code.");
    try { if(id) { const [r]=await pool.execute("UPDATE airlines SET airline_name=?,iata_code=?,icao_code=?,country=?,logo_url=?,is_active=? WHERE id=?",[name,code,icao,country,logoUrl,flag(input.active),id]); if(!r.affectedRows) throw new HttpError(404,"Airline not found."); return id; }
      const [r]=await pool.execute("INSERT INTO airlines (airline_name,iata_code,icao_code,country,logo_url,is_active) VALUES (?,?,?,?,?,?)",[name,code,icao,country,logoUrl,flag(input.active??true)]); return r.insertId;
    } catch(e) { if(e.code==="ER_DUP_ENTRY") throw new HttpError(409,"That airline code is already in use."); throw e; }
  },
  async deleteAirline(id) { const [[r]]=await pool.execute("SELECT COUNT(*) n FROM flight_schedules WHERE airline_id=?",[id]); if(Number(r.n)) { await pool.execute("UPDATE airlines SET is_active=FALSE WHERE id=?",[id]); return "deactivated"; } const [d]=await pool.execute("DELETE FROM airlines WHERE id=?",[id]); if(!d.affectedRows) throw new HttpError(404,"Airline not found."); return "deleted"; },

  async listAirports() { const [r]=await pool.execute("SELECT id,airport_name AS name,iata_code AS code,icao_code AS icaoCode,city,country_code AS countryCode,timezone,is_active AS active FROM airports ORDER BY city"); return r; },
  async getAirport(id) { const [r]=await pool.execute("SELECT id,airport_name AS name,iata_code AS code,icao_code AS icaoCode,city,country_code AS countryCode,timezone,is_active AS active FROM airports WHERE id=?",[id]); if(!r.length) throw new HttpError(404,"Airport not found."); return r[0]; },
  async saveAirport(input,id=null) {
    const name=requiredText(input.name,150,"Airport name"), code=requiredText(input.code,3,"IATA code").toUpperCase(), city=requiredText(input.city,100,"City"), countryCode=requiredText(input.countryCode,2,"Country code").toUpperCase(), icao=String(input.icaoCode||"").trim().toUpperCase()||null, timezone=String(input.timezone||"").trim()||null;
    if(!/^[A-Z0-9]{3}$/.test(code)||!/^[A-Z]{2}$/.test(countryCode)||(icao&&!/^[A-Z0-9]{4}$/.test(icao))) throw new HttpError(400,"Enter valid IATA, ICAO, and country codes.");
    try { if(id){const [r]=await pool.execute("UPDATE airports SET airport_name=?,iata_code=?,icao_code=?,city=?,country_code=?,timezone=?,is_active=? WHERE id=?",[name,code,icao,city,countryCode,timezone,flag(input.active),id]);if(!r.affectedRows)throw new HttpError(404,"Airport not found.");return id;}
      const [r]=await pool.execute("INSERT INTO airports (airport_name,iata_code,icao_code,city,country_code,timezone,is_active) VALUES (?,?,?,?,?,?,?)",[name,code,icao,city,countryCode,timezone,flag(input.active??true)]);return r.insertId;
    } catch(e){if(e.code==="ER_DUP_ENTRY")throw new HttpError(409,"That airport code is already in use.");throw e;}
  },
  async deleteAirport(id){const [[r]]=await pool.execute("SELECT COUNT(*) n FROM flight_schedules WHERE departure_airport_id=? OR arrival_airport_id=?",[id,id]);if(Number(r.n)){await pool.execute("UPDATE airports SET is_active=FALSE WHERE id=?",[id]);return "deactivated";}const[d]=await pool.execute("DELETE FROM airports WHERE id=?",[id]);if(!d.affectedRows)throw new HttpError(404,"Airport not found.");return "deleted";},

  async hotels(filters={}) { const [r]=await pool.execute("SELECT id,name,slug,description,address,city,country,country_code AS countryCode,latitude,longitude,star_rating AS starRating,rating,phone,email,website,image_url AS imageUrl,property_type AS propertyType,distance_from_center_km AS distanceFromCenterKm,TIME_FORMAT(check_in_time,'%H:%i') AS checkInTime,TIME_FORMAT(check_out_time,'%H:%i') AS checkOutTime,cancellation_policy AS cancellationPolicy,free_cancellation_hours AS freeCancellationHours,payment_policy AS paymentPolicy,prepayment_percent AS prepaymentPercent,status,created_at AS createdAt,updated_at AS updatedAt FROM hotels WHERE (?='' OR city LIKE ?) AND (?='' OR status=?) ORDER BY created_at DESC",[filters.search||'',`%${filters.search||''}%`,filters.status||'',filters.status||'']);return r; },
  async hotel(id){const[r]=await pool.execute("SELECT id,name,slug,description,address,city,country,country_code AS countryCode,latitude,longitude,star_rating AS starRating,rating,phone,email,website,image_url AS imageUrl,property_type AS propertyType,distance_from_center_km AS distanceFromCenterKm,TIME_FORMAT(check_in_time,'%H:%i') AS checkInTime,TIME_FORMAT(check_out_time,'%H:%i') AS checkOutTime,cancellation_policy AS cancellationPolicy,free_cancellation_hours AS freeCancellationHours,payment_policy AS paymentPolicy,prepayment_percent AS prepaymentPercent,status,created_at AS createdAt,updated_at AS updatedAt FROM hotels WHERE id=?",[id]);if(!r.length)throw new HttpError(404,"Hotel not found.");return r[0];},
  async saveHotel(x,id=null){if(x.imageUrl&&!isImageAddress(x.imageUrl))throw new HttpError(400,"The main image must be an http(s) address or a /images/ path.");const name=requiredText(x.name,180,"Name"),address=requiredText(x.address,255,"Address"),city=requiredText(x.city,100,"City"),country=requiredText(x.country,100,"Country"),cc=requiredText(x.countryCode,2,"Country code").toUpperCase();const stars=x.starRating==null||x.starRating===""?null:Number(x.starRating);if(!/^[A-Z]{2}$/.test(cc)||(stars!==null&&(!Number.isInteger(stars)||stars<1||stars>5)))throw new HttpError(400,"Enter a valid country code and 1–5 star rating.");const rating=x.rating==null||x.rating===""?null:Number(x.rating);if(rating!==null&&(!Number.isFinite(rating)||rating<0||rating>5))throw new HttpError(400,"Guest rating must be between 0 and 5.");const currentSlugRow = id ? (await pool.execute("SELECT slug FROM hotels WHERE id=? LIMIT 1",[id]))[0][0] : null;const currentSlug = currentSlugRow?.slug || null;const [existingRows]=await pool.execute(id ? "SELECT slug FROM hotels WHERE id != ? AND slug IS NOT NULL" : "SELECT slug FROM hotels WHERE slug IS NOT NULL", [id].filter((value) => value != null));const baseSlug = (createSlug(name) || 'hotel');const slug = currentSlug || buildUniqueSlug(baseSlug, existingRows.map((row)=>row.slug));const v=[name,slug,x.description||null,address,city,country,cc,x.latitude||null,x.longitude||null,stars,x.phone||null,x.email||null,x.website||null,x.imageUrl||null,flag(x.status??true)?'active':'inactive',rating];if(id){const[r]=await pool.execute("UPDATE hotels SET name=?,slug=?,description=?,address=?,city=?,country=?,country_code=?,latitude=?,longitude=?,star_rating=?,phone=?,email=?,website=?,image_url=?,status=?,rating=? WHERE id=?",[...v,id]);if(!r.affectedRows)throw new HttpError(404,"Hotel not found.");return id;}const[r]=await pool.execute("INSERT INTO hotels(name,slug,description,address,city,country,country_code,latitude,longitude,star_rating,phone,email,website,image_url,status,rating) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",v);return r.insertId;},
  /** Guest-facing policies and filters, saved alongside the core hotel record. */
  async saveHotelPolicies(id, x) {
    const optionalNumber = (value, min, max, label) => {
      if (value === undefined || value === null || value === "") return null;
      const number = Number(value);
      if (!Number.isFinite(number) || number < min || number > max) throw new HttpError(400, `${label} must be between ${min} and ${max}.`);
      return number;
    };
    const time = (value, label) => {
      if (!value) return null;
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(value))) throw new HttpError(400, `${label} must be a time like 14:00.`);
      return `${value}:00`;
    };
    const propertyType = String(x.propertyType || "hotel");
    if (!["hotel", "guest_house", "apartment", "villa", "resort", "homestay", "hostel"].includes(propertyType)) throw new HttpError(400, "Choose a valid property type.");
    const paymentPolicy = String(x.paymentPolicy || "pay_at_hotel");
    if (!["pay_at_hotel", "partial", "full"].includes(paymentPolicy)) throw new HttpError(400, "Choose a valid payment rule.");
    const prepayment = optionalNumber(x.prepaymentPercent, 1, 99, "Prepayment percent");
    if (paymentPolicy === "partial" && prepayment === null) throw new HttpError(400, "Enter the prepayment percent for partial payment.");
    const freeHours = optionalNumber(x.freeCancellationHours, 0, 2160, "Free cancellation hours");
    await pool.execute(
      "UPDATE hotels SET property_type=?, distance_from_center_km=?, check_in_time=?, check_out_time=?, cancellation_policy=?, free_cancellation_hours=?, payment_policy=?, prepayment_percent=? WHERE id=?",
      [propertyType, optionalNumber(x.distanceFromCenterKm, 0, 1000, "Distance from centre"), time(x.checkInTime, "Check-in time"), time(x.checkOutTime, "Check-out time"),
       String(x.cancellationPolicy || "").trim().slice(0, 1000) || null, freeHours === null ? null : Math.round(freeHours), paymentPolicy,
       paymentPolicy === "partial" ? Math.round(prepayment) : null, id],
    );
  },
  async deleteHotel(id){const[r]=await pool.execute("UPDATE hotels SET status='inactive' WHERE id=? AND status<>'inactive'",[id]);if(!r.affectedRows)throw new HttpError(404,"Hotel not found or already inactive.");},
  async rooms(hotelId){await this.hotel(hotelId);const[r]=await pool.execute("SELECT * FROM hotel_rooms WHERE hotel_id=? ORDER BY room_name",[hotelId]);return r;},
  async saveRoom(hotelId,x,id=null){await this.hotel(hotelId);const name=requiredText(x.roomName,120,"Room name"),type=requiredText(x.roomType,80,"Room type"),capacity=Number(x.capacity),price=Number(x.pricePerNight),total=Number(x.totalRooms),available=Number(x.availableRooms);if(!Number.isInteger(capacity)||capacity<1||capacity>20||!Number.isFinite(price)||price<0||!Number.isInteger(total)||total<0||!Number.isInteger(available)||available<0||available>total)throw new HttpError(400,"Enter valid room capacity, price, and inventory.");const values=[name,type,x.description||null,capacity,x.bedType||null,price,String(x.currency||'NPR').toUpperCase(),total,available,flag(x.status??true)?'active':'inactive'];if(id){const[r]=await pool.execute("UPDATE hotel_rooms SET room_name=?,room_type=?,description=?,capacity=?,bed_type=?,price_per_night=?,currency=?,total_rooms=?,available_rooms=?,status=? WHERE id=? AND hotel_id=?",[...values,id,hotelId]);if(!r.affectedRows)throw new HttpError(404,"Room not found.");return id;}const[r]=await pool.execute("INSERT INTO hotel_rooms(room_name,room_type,description,capacity,bed_type,price_per_night,currency,total_rooms,available_rooms,status,hotel_id) VALUES(?,?,?,?,?,?,?,?,?,?,?)",[...values,hotelId]);return r.insertId;},
  async deleteRoom(hotelId,id){const[r]=await pool.execute("UPDATE hotel_rooms SET status='inactive' WHERE id=? AND hotel_id=? AND status='active'",[id,hotelId]);if(!r.affectedRows)throw new HttpError(404,"Room not found or inactive.");},

  async payments(){const[r]=await pool.execute("SELECT dp.id,dp.booking_id AS bookingId,b.booking_reference AS bookingReference,dp.transaction_reference AS transactionReference,dp.amount,dp.currency,dp.payment_status AS status,dp.provider,dp.created_at AS paidAt,b.is_demo AS isDemo FROM demo_payments dp JOIN bookings b ON b.id=dp.booking_id ORDER BY dp.created_at DESC LIMIT 500");return r.map(x=>({...x,amount:Number(x.amount),isDemo:Boolean(x.isDemo)}));},
  async listBookings(filters={}){const[r]=await pool.execute(`SELECT b.id,b.booking_reference AS reference,b.booking_status AS status,b.travel_date AS travelDate,b.total_amount AS totalAmount,b.currency,b.is_demo AS isDemo,b.created_at AS createdAt,dp.payment_status AS paymentStatus,dp.transaction_reference AS transactionReference,COALESCE(fs.flight_number,fo.flight_number) AS flightNumber,COALESCE(dep.iata_code,fo.origin_code) AS fromCode,COALESCE(arr.iata_code,fo.destination_code) AS toCode,(SELECT GROUP_CONCAT(CONCAT(p.first_name,' ',p.last_name) SEPARATOR ', ') FROM passengers p WHERE p.booking_id=b.id) AS passengers FROM bookings b LEFT JOIN demo_payments dp ON dp.booking_id=b.id LEFT JOIN flight_schedules fs ON fs.id=b.flight_schedule_id LEFT JOIN airports dep ON dep.id=fs.departure_airport_id LEFT JOIN airports arr ON arr.id=fs.arrival_airport_id LEFT JOIN flight_offers fo ON fo.id=b.flight_offer_id WHERE (?='' OR b.booking_reference LIKE ? OR EXISTS(SELECT 1 FROM passengers p WHERE p.booking_id=b.id AND CONCAT(p.first_name,' ',p.last_name) LIKE ?)) AND (?='' OR b.booking_status=?) AND (?='' OR COALESCE(dp.payment_status,'PENDING')=?) AND (?='' OR b.travel_date=?) ORDER BY b.created_at DESC LIMIT 500`,[filters.search||'',`%${filters.search||''}%`,`%${filters.search||''}%`,filters.status||'',filters.status||'',filters.paymentStatus||'',filters.paymentStatus||'',filters.travelDate||'',filters.travelDate||'']);return r.map(x=>({...x,totalAmount:Number(x.totalAmount),isDemo:Boolean(x.isDemo)}));},
  async booking(id){const[r]=await pool.execute(`SELECT b.id,b.booking_reference AS reference,b.booking_status AS status,b.travel_date AS travelDate,b.total_amount AS totalAmount,b.currency,b.is_demo AS isDemo,b.created_at AS createdAt,dp.payment_status AS paymentStatus,dp.transaction_reference AS transactionReference,dp.amount AS paymentAmount,dp.provider,dp.currency AS paymentCurrency,dp.created_at AS paidAt FROM bookings b LEFT JOIN demo_payments dp ON dp.booking_id=b.id WHERE b.id=?`,[id]);if(!r.length)throw new HttpError(404,'Booking not found.');return {...r[0],totalAmount:Number(r[0].totalAmount),paymentAmount:r[0].paymentAmount==null?null:Number(r[0].paymentAmount),isDemo:Boolean(r[0].isDemo)};},
  async updateBookingStatus(id,status){const allowed={PENDING_PAYMENT:['CANCELLED'],CONFIRMED:['CANCELLED','COMPLETED'],CANCELLED:[],COMPLETED:[]};const c=await pool.getConnection();try{await c.beginTransaction();const[r]=await c.execute('SELECT booking_status AS status FROM bookings WHERE id=? FOR UPDATE',[id]);if(!r.length)throw new HttpError(404,'Booking not found.');if(!allowed[r[0].status]?.includes(status))throw new HttpError(409,`Cannot change booking from ${r[0].status} to ${status}.`);await c.execute('UPDATE bookings SET booking_status=? WHERE id=?',[status,id]);await c.commit();}catch(e){await c.rollback();throw e;}finally{c.release();}},
  async users(search=''){const[r]=await pool.execute("SELECT id,full_name AS fullName,email,role,account_status AS accountStatus,created_at AS createdAt FROM users WHERE (?='' OR full_name LIKE ? OR email LIKE ?) ORDER BY created_at DESC LIMIT 500",[search,`%${search}%`,`%${search}%`]);return r;},
  async updateUser(id,x){const name=requiredText(x.fullName,150,'Name'),email=requiredText(x.email,254,'Email').toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new HttpError(400,'Enter a valid email.');try{const[r]=await pool.execute('UPDATE users SET full_name=?,email=? WHERE id=?',[name,email,id]);if(!r.affectedRows)throw new HttpError(404,'User not found.');}catch(e){if(e.code==='ER_DUP_ENTRY')throw new HttpError(409,'Email is already used.');throw e;}},
  async updateUserStatus(id,status,actingAdminId){if(!['active','suspended'].includes(status))throw new HttpError(400,'Status must be active or suspended.');const c=await pool.getConnection();try{await c.beginTransaction();const[r]=await c.execute('SELECT role,account_status AS accountStatus FROM users WHERE id=? FOR UPDATE',[id]);if(!r.length)throw new HttpError(404,'User not found.');if(id===Number(actingAdminId)&&status!=='active')throw new HttpError(409,'You cannot suspend your own admin account.');if(r[0].role==='admin'&&r[0].accountStatus==='active'&&status!=='active'){const[admins]=await c.execute("SELECT id FROM users WHERE role='admin' AND account_status='active' ORDER BY id FOR UPDATE");if(admins.length<=1)throw new HttpError(409,'Cannot suspend the last active administrator.');}await c.execute('UPDATE users SET account_status=? WHERE id=?',[status,id]);await c.commit();}catch(e){await c.rollback();throw e;}finally{c.release();}},
  async updateUserRole(id,role,actingAdminId){if(!['admin','customer'].includes(role))throw new HttpError(400,'Role must be admin or customer.');const c=await pool.getConnection();try{await c.beginTransaction();const[r]=await c.execute('SELECT role,account_status AS accountStatus FROM users WHERE id=? FOR UPDATE',[id]);if(!r.length)throw new HttpError(404,'User not found.');if(['driver','provider'].includes(r[0].role))throw new HttpError(409,'Driver and partner accounts keep their role. Suspend the account or review it under Drivers or Partners instead.');if(id===Number(actingAdminId)&&role!=='admin')throw new HttpError(409,'You cannot demote your own admin account.');if(r[0].role==='admin'&&r[0].accountStatus==='active'&&role!=='admin'){const[admins]=await c.execute("SELECT id FROM users WHERE role='admin' AND account_status='active' ORDER BY id FOR UPDATE");if(admins.length<=1)throw new HttpError(409,'Cannot demote the last active administrator.');}await c.execute('UPDATE users SET role=? WHERE id=?',[role,id]);await c.commit();}catch(e){await c.rollback();throw e;}finally{c.release();}},
  async fares(){const[r]=await pool.execute(`SELECT f.id,f.flight_schedule_id AS flightId,fs.flight_number AS flightNumber,dep.iata_code AS fromCode,arr.iata_code AS toCode,f.amount,f.currency,f.fare_type AS fareType,f.cabin_class AS cabinClass,f.refundable,f.fare_status AS fareStatus,f.fare_source AS fareSource,f.source_verified_at AS verifiedAt,DATE_FORMAT(f.valid_from,'%Y-%m-%dT%H:%i') AS validFrom,DATE_FORMAT(f.valid_until,'%Y-%m-%dT%H:%i') AS validUntil,f.checked_baggage_kg AS checkedBaggageKg,f.cabin_baggage_kg AS cabinBaggageKg,f.cancellation_policy AS cancellationPolicy,f.booking_conditions AS bookingConditions FROM fares f JOIN flight_schedules fs ON fs.id=f.flight_schedule_id JOIN airports dep ON dep.id=fs.departure_airport_id JOIN airports arr ON arr.id=fs.arrival_airport_id ORDER BY f.created_at DESC LIMIT 500`);return r.map(x=>({...x,amount:Number(x.amount),refundable:Boolean(Number(x.refundable))}));},
  /** Validated fare fields; publication records a verification timestamp only after explicit admin attestation. */
  fareInput(x){
    const amount=Number(x.amount),currency=String(x.currency||'').trim().toUpperCase(),status=String(x.fareStatus||'unverified'),cabinClass=String(x.cabinClass||'economy');
    if(!Number.isFinite(amount)||amount<0||amount>999999999||!/^[A-Z]{3}$/.test(currency))throw new HttpError(400,"Enter a valid amount and three-letter currency.");
    if(!['published','expired','unverified'].includes(status))throw new HttpError(400,"Choose a valid fare status.");
    if(!['economy','premium_economy','business','first'].includes(cabinClass))throw new HttpError(400,"Choose a valid cabin class.");
    if(status==='published'&&amount<=0)throw new HttpError(400,"A published fare needs a price above zero.");
    const when=(v,label)=>{
      const t=String(v??'').trim();
      if(!t)return null;
      const normalized=t.length===16?`${t}:00`:t;
      if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(normalized)||Number(normalized.slice(0,4))<1000){
        throw new HttpError(400,`${label} must be a valid date and time.`);
      }
      const parsed=new Date(`${normalized}Z`);
      if(Number.isNaN(parsed.valueOf())||parsed.toISOString().slice(0,19)!==normalized){
        throw new HttpError(400,`${label} must be a valid date and time.`);
      }
      return normalized.replace('T',' ');
    };
    const validFrom=when(x.validFrom,'Valid from'),validUntil=when(x.validUntil,'Valid until');
    if(validFrom&&validUntil&&validUntil<=validFrom)throw new HttpError(400,"Valid until must be after valid from.");
    const kg=(v,max,label)=>{if(v===undefined||v===null||v==='')return null;const n=Number(v);if(!Number.isSafeInteger(n)||n<0||n>max)throw new HttpError(400,`${label} must be a whole number from 0 to ${max}.`);return n;};
    const text=(v,max)=>String(v??'').trim().slice(0,max)||null;
    const fareSource=requiredText(x.fareSource,255,'Fare source');
    const verifyFare=x.verifyFare===true||x.verifyFare==='true'||x.verifyFare===1||x.verifyFare==='1';
    if(verifyFare&&status!=='published')throw new HttpError(400,'Set the fare status to published when verifying it.');
    return{amount,currency,status,cabinClass,fareType:requiredText(x.fareType,50,'Fare name'),fareSource,verifyFare,validFrom,validUntil,refundable:x.refundable===true||x.refundable==='true'||x.refundable===1?1:0,checkedBaggageKg:kg(x.checkedBaggageKg,100,'Checked baggage'),cabinBaggageKg:kg(x.cabinBaggageKg,30,'Cabin baggage'),cancellationPolicy:text(x.cancellationPolicy,1000),bookingConditions:text(x.bookingConditions,1000)};
  },
  async updateFare(id,x){
    const v=this.fareInput(x),connection=await pool.getConnection();
    try{
      await connection.beginTransaction();
      const [rows]=await connection.execute("SELECT amount,currency,fare_source AS fareSource,fare_status AS fareStatus,source_verified_at AS verifiedAt FROM fares WHERE id=? FOR UPDATE",[id]);
      if(!rows.length)throw new HttpError(404,"Fare not found.");
      const current=rows[0],detailsChanged=Number(current.amount)!==v.amount||String(current.currency??'')!==v.currency||String(current.fareSource??'')!==v.fareSource;
      const alreadyVerified=current.fareStatus==='published'&&Boolean(current.verifiedAt);
      if(v.status==='published'&&!v.verifyFare&&(!alreadyVerified||detailsChanged)){
        throw new HttpError(400,'Explicitly verify this fare against its source before publishing it.');
      }
      const verifiedAt=v.status!=='published'?null:v.verifyFare?true:current.verifiedAt;
      await connection.execute("UPDATE fares SET amount=?,currency=?,fare_type=?,cabin_class=?,refundable=?,fare_status=?,fare_source=?,source_verified_at=IF(?=1,NOW(),?),valid_from=?,valid_until=?,checked_baggage_kg=?,cabin_baggage_kg=?,cancellation_policy=?,booking_conditions=? WHERE id=?",[v.amount,v.currency,v.fareType,v.cabinClass,v.refundable,v.status,v.fareSource,verifiedAt===true?1:0,verifiedAt===true?null:verifiedAt,v.validFrom,v.validUntil,v.checkedBaggageKg,v.cabinBaggageKg,v.cancellationPolicy,v.bookingConditions,id]);
      await connection.commit();
      return v.status;
    }catch(error){await connection.rollback();throw error;}finally{connection.release();}
  },
  async createFare(x){
    const flightId=intId(x.flightId);if(!flightId)throw new HttpError(400,'Choose a flight schedule.');
    const v=this.fareInput(x);
    if(v.status==='published'&&!v.verifyFare)throw new HttpError(400,'Explicitly verify this fare against its source before publishing it.');
    const [f]=await pool.execute("SELECT id FROM flight_schedules WHERE id=?",[flightId]);
    if(!f.length)throw new HttpError(404,'Flight schedule not found.');
    const [r]=await pool.execute("INSERT INTO fares(flight_schedule_id,amount,currency,fare_type,cabin_class,refundable,fare_status,fare_source,source_verified_at,valid_from,valid_until,checked_baggage_kg,cabin_baggage_kg,cancellation_policy,booking_conditions) VALUES(?,?,?,?,?,?,?,?,IF(?=1,NOW(),NULL),?,?,?,?,?,?)",[flightId,v.amount,v.currency,v.fareType,v.cabinClass,v.refundable,v.status,v.fareSource,v.verifyFare?1:0,v.validFrom,v.validUntil,v.checkedBaggageKg,v.cabinBaggageKg,v.cancellationPolicy,v.bookingConditions]);
    return{id:r.insertId,status:v.status};
  },
  async deleteFare(id){const[r]=await pool.execute("UPDATE fares SET fare_status='expired',source_verified_at=NULL WHERE id=? AND fare_status<>'expired'",[id]);if(!r.affectedRows)throw new HttpError(404,'Fare not found or expired.');},

  async auditLogs(){const[r]=await pool.execute("SELECT l.id,l.action,l.entity_type AS entityType,l.entity_id AS entityId,l.description,l.ip_address AS ipAddress,l.user_agent AS userAgent,l.created_at AS createdAt,u.full_name AS adminName FROM admin_audit_logs l JOIN users u ON u.id=l.admin_user_id ORDER BY l.created_at DESC LIMIT 500");return r;},
  async profile(adminId){const[r]=await pool.execute("SELECT id,full_name AS fullName,email,role,account_status AS accountStatus,created_at AS createdAt FROM users WHERE id=?",[adminId]);if(!r.length)throw new HttpError(404,"Admin account not found.");return r[0];},
  async updateProfile(id,x){const name=requiredText(x.fullName,150,"Name"),email=requiredText(x.email,254,"Email").toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new HttpError(400,"Enter a valid email.");try{const[r]=await pool.execute("UPDATE users SET full_name=?,email=? WHERE id=? AND role='admin'",[name,email,id]);if(!r.affectedRows)throw new HttpError(404,"Admin not found.");}catch(e){if(e.code==="ER_DUP_ENTRY")throw new HttpError(409,"Email is already used.");throw e;}},
};

export { intId };
export default AdminManagement;
