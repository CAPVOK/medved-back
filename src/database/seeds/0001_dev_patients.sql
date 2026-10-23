-- Synthetic, isolated legacy tenant; never attached to a doctor automatically.
INSERT INTO organizations (id, active)
VALUES ('00000000-0000-4000-8000-000000000001', false)
ON CONFLICT DO NOTHING;

INSERT INTO patients (organization_id, display_name)
SELECT '00000000-0000-4000-8000-000000000001', 'Синтетический пациент'
WHERE NOT EXISTS (
  SELECT 1 FROM patients WHERE organization_id = '00000000-0000-4000-8000-000000000001'
);
