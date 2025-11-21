// backend/src/routes/doctors.js
const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const {
  getAllDoctors,
  getDoctorById,
  getDoctorAppointments,
  getAvailableSlots
} = require('../controllers/doctorController');

// Public routes (no auth required)
router.get('/', getAllDoctors);
router.get('/:id', getDoctorById);

// Protected routes
router.get('/:id/appointments', authenticate, getDoctorAppointments);
router.get('/:id/available-slots', authenticate, getAvailableSlots);

module.exports = router;

// ============================================

// backend/src/routes/appointments.js
const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const {
  createAppointment,
  getMyAppointments,
  getAppointmentById,
  updateAppointment,
  cancelAppointment
} = require('../controllers/appointmentController');

// All appointment routes require authentication
router.use(authenticate);

// CRUD operations
router.post('/', createAppointment);           // CREATE
router.get('/', getMyAppointments);            // READ (all)
router.get('/:id', getAppointmentById);        // READ (single)
router.put('/:id', updateAppointment);         // UPDATE
router.delete('/:id', cancelAppointment);      // DELETE (cancel)

module.exports = router;