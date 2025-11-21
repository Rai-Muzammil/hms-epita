-- Healthcare Appointment System Database Schema
-- File: backend/schema.sql

-- Create database (run this separately)
-- CREATE DATABASE healthcare_db;

-- Connect to database
\c healthcare_db;

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Doctors table
CREATE TABLE doctors (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    cognito_sub VARCHAR(255) UNIQUE NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    specialization VARCHAR(100) NOT NULL,
    phone VARCHAR(20),
    bio TEXT,
    consultation_fee DECIMAL(10, 2) DEFAULT 0.00,
    available_days VARCHAR(50)[], -- Array of days: ['Monday', 'Tuesday']
    available_time_start TIME DEFAULT '09:00',
    available_time_end TIME DEFAULT '17:00',
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Patients table
CREATE TABLE patients (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    cognito_sub VARCHAR(255) UNIQUE NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    phone VARCHAR(20),
    date_of_birth DATE,
    gender VARCHAR(20),
    address TEXT,
    blood_group VARCHAR(5),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Appointments table
CREATE TABLE appointments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    doctor_id UUID NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
    appointment_date DATE NOT NULL,
    appointment_time TIME NOT NULL,
    duration_minutes INTEGER DEFAULT 30,
    status VARCHAR(20) DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'cancelled', 'no-show')),
    reason TEXT,
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_doctor_time UNIQUE (doctor_id, appointment_date, appointment_time)
);

-- Create indexes for better query performance
CREATE INDEX idx_appointments_patient ON appointments(patient_id);
CREATE INDEX idx_appointments_doctor ON appointments(doctor_id);
CREATE INDEX idx_appointments_date ON appointments(appointment_date);
CREATE INDEX idx_appointments_status ON appointments(status);
CREATE INDEX idx_doctors_specialization ON doctors(specialization);
CREATE INDEX idx_doctors_email ON doctors(email);
CREATE INDEX idx_patients_email ON patients(email);

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Triggers for updated_at
CREATE TRIGGER update_doctors_updated_at BEFORE UPDATE ON doctors
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_patients_updated_at BEFORE UPDATE ON patients
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_appointments_updated_at BEFORE UPDATE ON appointments
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Insert sample doctors
INSERT INTO doctors (cognito_sub, full_name, email, specialization, phone, bio, consultation_fee, available_days, available_time_start, available_time_end) VALUES
('sample-sub-1', 'Dr. Sarah Johnson', 'dr.johnson@healthcare.com', 'Cardiology', '+1-555-0101', 'Board-certified cardiologist with 15 years of experience.', 150.00, ARRAY['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], '09:00', '17:00'),
('sample-sub-2', 'Dr. Michael Chen', 'dr.chen@healthcare.com', 'Dermatology', '+1-555-0102', 'Specialist in skin conditions and cosmetic dermatology.', 120.00, ARRAY['Monday', 'Wednesday', 'Friday'], '10:00', '18:00'),
('sample-sub-3', 'Dr. Emily Rodriguez', 'dr.rodriguez@healthcare.com', 'Pediatrics', '+1-555-0103', 'Pediatrician dedicated to child health and wellness.', 100.00, ARRAY['Tuesday', 'Thursday', 'Friday', 'Saturday'], '08:00', '16:00'),
('sample-sub-4', 'Dr. James Wilson', 'dr.wilson@healthcare.com', 'Orthopedics', '+1-555-0104', 'Orthopedic surgeon specializing in sports injuries.', 180.00, ARRAY['Monday', 'Tuesday', 'Wednesday', 'Thursday'], '09:00', '15:00'),
('sample-sub-5', 'Dr. Lisa Patel', 'dr.patel@healthcare.com', 'General Practice', '+1-555-0105', 'Family physician providing comprehensive primary care.', 80.00, ARRAY['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], '08:00', '18:00');

-- Views for easier querying
CREATE VIEW upcoming_appointments AS
SELECT 
    a.id,
    a.appointment_date,
    a.appointment_time,
    a.status,
    a.reason,
    p.full_name as patient_name,
    p.email as patient_email,
    p.phone as patient_phone,
    d.full_name as doctor_name,
    d.specialization,
    d.consultation_fee
FROM appointments a
JOIN patients p ON a.patient_id = p.id
JOIN doctors d ON a.doctor_id = d.id
WHERE a.appointment_date >= CURRENT_DATE
ORDER BY a.appointment_date, a.appointment_time;

-- Grant permissions (adjust as needed)
-- GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO healthcare_user;
-- GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO healthcare_user;