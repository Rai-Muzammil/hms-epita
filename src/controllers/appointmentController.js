// backend/src/controllers/appointmentController.js
const db = require('../config/database');

// CREATE - Book a new appointment
const createAppointment = async (req, res) => {
  try {
    const { doctor_id, appointment_date, appointment_time, reason } = req.body;
    const patientSub = req.user.sub;

    // Validate required fields
    if (!doctor_id || !appointment_date || !appointment_time) {
      return res.status(400).json({
        success: false,
        message: 'Doctor ID, date, and time are required'
      });
    }

    // Get or create patient record
    let patientResult = await db.query(
      'SELECT id FROM patients WHERE cognito_sub = $1',
      [patientSub]
    );

    let patientId;
    if (patientResult.rows.length === 0) {
      // Create patient record
      const newPatient = await db.query(
        `INSERT INTO patients (cognito_sub, full_name, email) 
         VALUES ($1, $2, $3) RETURNING id`,
        [patientSub, req.user.username || 'Patient', req.user.email]
      );
      patientId = newPatient.rows[0].id;
    } else {
      patientId = patientResult.rows[0].id;
    }

    // Check if slot is available
    const conflictCheck = await db.query(
      `SELECT id FROM appointments 
       WHERE doctor_id = $1 AND appointment_date = $2 AND appointment_time = $3 
       AND status != 'cancelled'`,
      [doctor_id, appointment_date, appointment_time]
    );

    if (conflictCheck.rows.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'This time slot is already booked'
      });
    }

    // Create appointment
    const result = await db.query(
      `INSERT INTO appointments 
       (patient_id, doctor_id, appointment_date, appointment_time, reason, status) 
       VALUES ($1, $2, $3, $4, $5, 'scheduled') 
       RETURNING *`,
      [patientId, doctor_id, appointment_date, appointment_time, reason]
    );

    res.status(201).json({
      success: true,
      message: 'Appointment booked successfully',
      data: result.rows[0]
    });
  } catch (error) {
    console.error('Error creating appointment:', error);
    res.status(500).json({
      success: false,
      message: 'Error booking appointment',
      error: error.message
    });
  }
};

// READ - Get all appointments for logged-in patient
const getMyAppointments = async (req, res) => {
  try {
    const patientSub = req.user.sub;
    const { status } = req.query;

    // Get patient ID
    const patientResult = await db.query(
      'SELECT id FROM patients WHERE cognito_sub = $1',
      [patientSub]
    );

    if (patientResult.rows.length === 0) {
      return res.status(200).json({
        success: true,
        count: 0,
        data: []
      });
    }

    const patientId = patientResult.rows[0].id;

    let query = `
      SELECT 
        a.id, a.appointment_date, a.appointment_time, a.duration_minutes,
        a.status, a.reason, a.notes, a.created_at,
        d.full_name as doctor_name, d.specialization, d.consultation_fee,
        d.phone as doctor_phone, d.email as doctor_email
      FROM appointments a
      JOIN doctors d ON a.doctor_id = d.id
      WHERE a.patient_id = $1
    `;
    const params = [patientId];

    if (status) {
      query += ' AND a.status = $2';
      params.push(status);
    }

    query += ' ORDER BY a.appointment_date DESC, a.appointment_time DESC';

    const result = await db.query(query, params);

    res.status(200).json({
      success: true,
      count: result.rows.length,
      data: result.rows
    });
  } catch (error) {
    console.error('Error fetching appointments:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching appointments',
      error: error.message
    });
  }
};

// READ - Get single appointment by ID
const getAppointmentById = async (req, res) => {
  try {
    const { id } = req.params;
    const patientSub = req.user.sub;

    // Get patient ID
    const patientResult = await db.query(
      'SELECT id FROM patients WHERE cognito_sub = $1',
      [patientSub]
    );

    if (patientResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Patient not found'
      });
    }

    const result = await db.query(
      `SELECT 
        a.id, a.appointment_date, a.appointment_time, a.duration_minutes,
        a.status, a.reason, a.notes, a.created_at,
        d.full_name as doctor_name, d.specialization, d.consultation_fee,
        d.phone as doctor_phone, d.email as doctor_email
      FROM appointments a
      JOIN doctors d ON a.doctor_id = d.id
      WHERE a.id = $1 AND a.patient_id = $2`,
      [id, patientResult.rows[0].id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Appointment not found'
      });
    }

    res.status(200).json({
      success: true,
      data: result.rows[0]
    });
  } catch (error) {
    console.error('Error fetching appointment:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching appointment',
      error: error.message
    });
  }
};

// UPDATE - Update appointment
const updateAppointment = async (req, res) => {
  try {
    const { id } = req.params;
    const { appointment_date, appointment_time, reason, notes } = req.body;
    const patientSub = req.user.sub;

    // Get patient ID
    const patientResult = await db.query(
      'SELECT id FROM patients WHERE cognito_sub = $1',
      [patientSub]
    );

    if (patientResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Patient not found'
      });
    }

    // Check if appointment exists and belongs to patient
    const appointmentCheck = await db.query(
      'SELECT id, doctor_id, status FROM appointments WHERE id = $1 AND patient_id = $2',
      [id, patientResult.rows[0].id]
    );

    if (appointmentCheck.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Appointment not found'
      });
    }

    const currentAppointment = appointmentCheck.rows[0];

    // Don't allow updating completed or cancelled appointments
    if (currentAppointment.status === 'completed' || currentAppointment.status === 'cancelled') {
      return res.status(400).json({
        success: false,
        message: 'Cannot update completed or cancelled appointments'
      });
    }

    // If updating time/date, check for conflicts
    if (appointment_date && appointment_time) {
      const conflictCheck = await db.query(
        `SELECT id FROM appointments 
         WHERE doctor_id = $1 AND appointment_date = $2 AND appointment_time = $3 
         AND status != 'cancelled' AND id != $4`,
        [currentAppointment.doctor_id, appointment_date, appointment_time, id]
      );

      if (conflictCheck.rows.length > 0) {
        return res.status(409).json({
          success: false,
          message: 'This time slot is already booked'
        });
      }
    }

    // Build update query dynamically
    const updates = [];
    const values = [];
    let paramCount = 1;

    if (appointment_date) {
      updates.push(`appointment_date = $${paramCount}`);
      values.push(appointment_date);
      paramCount++;
    }
    if (appointment_time) {
      updates.push(`appointment_time = $${paramCount}`);
      values.push(appointment_time);
      paramCount++;
    }
    if (reason !== undefined) {
      updates.push(`reason = $${paramCount}`);
      values.push(reason);
      paramCount++;
    }
    if (notes !== undefined) {
      updates.push(`notes = $${paramCount}`);
      values.push(notes);
      paramCount++;
    }

    if (updates.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No fields to update'
      });
    }

    values.push(id);
    const query = `UPDATE appointments SET ${updates.join(', ')} WHERE id = $${paramCount} RETURNING *`;

    const result = await db.query(query, values);

    res.status(200).json({
      success: true,
      message: 'Appointment updated successfully',
      data: result.rows[0]
    });
  } catch (error) {
    console.error('Error updating appointment:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating appointment',
      error: error.message
    });
  }
};

// DELETE - Cancel appointment
const cancelAppointment = async (req, res) => {
  try {
    const { id } = req.params;
    const patientSub = req.user.sub;

    // Get patient ID
    const patientResult = await db.query(
      'SELECT id FROM patients WHERE cognito_sub = $1',
      [patientSub]
    );

    if (patientResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Patient not found'
      });
    }

    // Check if appointment exists and belongs to patient
    const result = await db.query(
      `UPDATE appointments 
       SET status = 'cancelled' 
       WHERE id = $1 AND patient_id = $2 AND status = 'scheduled'
       RETURNING *`,
      [id, patientResult.rows[0].id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Appointment not found or cannot be cancelled'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Appointment cancelled successfully',
      data: result.rows[0]
    });
  } catch (error) {
    console.error('Error cancelling appointment:', error);
    res.status(500).json({
      success: false,
      message: 'Error cancelling appointment',
      error: error.message
    });
  }
};

module.exports = {
  createAppointment,
  getMyAppointments,
  getAppointmentById,
  updateAppointment,
  cancelAppointment
};
