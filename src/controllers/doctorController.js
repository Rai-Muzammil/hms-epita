// backend/src/controllers/doctorController.js
const db = require('../config/database');

// Get all active doctors
const getAllDoctors = async (req, res) => {
  try {
    const { specialization } = req.query;
    
    let query = `
      SELECT 
        id, full_name, email, specialization, phone, bio, 
        consultation_fee, available_days, available_time_start, 
        available_time_end, is_active
      FROM doctors 
      WHERE is_active = true
    `;
    const params = [];

    if (specialization) {
      query += ' AND specialization = $1';
      params.push(specialization);
    }

    query += ' ORDER BY full_name';

    const result = await db.query(query, params);

    res.status(200).json({
      success: true,
      count: result.rows.length,
      data: result.rows
    });
  } catch (error) {
    console.error('Error fetching doctors:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching doctors',
      error: error.message
    });
  }
};

// Get doctor by ID
const getDoctorById = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await db.query(
      `SELECT 
        id, full_name, email, specialization, phone, bio, 
        consultation_fee, available_days, available_time_start, 
        available_time_end, is_active
      FROM doctors 
      WHERE id = $1 AND is_active = true`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Doctor not found'
      });
    }

    res.status(200).json({
      success: true,
      data: result.rows[0]
    });
  } catch (error) {
    console.error('Error fetching doctor:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching doctor',
      error: error.message
    });
  }
};

// Get doctor's appointments
const getDoctorAppointments = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, date } = req.query;

    let query = `
      SELECT 
        a.id, a.appointment_date, a.appointment_time, a.duration_minutes,
        a.status, a.reason, a.notes,
        p.full_name as patient_name, p.email as patient_email, 
        p.phone as patient_phone
      FROM appointments a
      JOIN patients p ON a.patient_id = p.id
      WHERE a.doctor_id = $1
    `;
    const params = [id];
    let paramCount = 1;

    if (status) {
      paramCount++;
      query += ` AND a.status = $${paramCount}`;
      params.push(status);
    }

    if (date) {
      paramCount++;
      query += ` AND a.appointment_date = $${paramCount}`;
      params.push(date);
    }

    query += ' ORDER BY a.appointment_date DESC, a.appointment_time DESC';

    const result = await db.query(query, params);

    res.status(200).json({
      success: true,
      count: result.rows.length,
      data: result.rows
    });
  } catch (error) {
    console.error('Error fetching doctor appointments:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching appointments',
      error: error.message
    });
  }
};

// Get available time slots for a doctor on a specific date
const getAvailableSlots = async (req, res) => {
  try {
    const { id } = req.params;
    const { date } = req.query;

    if (!date) {
      return res.status(400).json({
        success: false,
        message: 'Date is required'
      });
    }

    // Get doctor info
    const doctorResult = await db.query(
      'SELECT available_time_start, available_time_end, available_days FROM doctors WHERE id = $1',
      [id]
    );

    if (doctorResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Doctor not found'
      });
    }

    const doctor = doctorResult.rows[0];
    const requestDate = new Date(date);
    const dayName = requestDate.toLocaleDateString('en-US', { weekday: 'long' });

    // Check if doctor is available on this day
    if (!doctor.available_days.includes(dayName)) {
      return res.status(200).json({
        success: true,
        message: 'Doctor not available on this day',
        data: []
      });
    }

    // Get booked appointments for this date
    const bookedResult = await db.query(
      `SELECT appointment_time FROM appointments 
       WHERE doctor_id = $1 AND appointment_date = $2 AND status != 'cancelled'`,
      [id, date]
    );

    const bookedTimes = bookedResult.rows.map(row => row.appointment_time);

    // Generate time slots (30-minute intervals)
    const slots = [];
    const startTime = new Date(`2000-01-01T${doctor.available_time_start}`);
    const endTime = new Date(`2000-01-01T${doctor.available_time_end}`);

    while (startTime < endTime) {
      const timeString = startTime.toTimeString().substring(0, 5);
      const isBooked = bookedTimes.some(bt => bt.substring(0, 5) === timeString);
      
      slots.push({
        time: timeString,
        available: !isBooked
      });

      startTime.setMinutes(startTime.getMinutes() + 30);
    }

    res.status(200).json({
      success: true,
      data: slots
    });
  } catch (error) {
    console.error('Error fetching available slots:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching available slots',
      error: error.message
    });
  }
};

module.exports = {
  getAllDoctors,
  getDoctorById,
  getDoctorAppointments,
  getAvailableSlots
};