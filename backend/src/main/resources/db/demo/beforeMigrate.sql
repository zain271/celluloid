DO $$
BEGIN
  IF current_database() <> 'celluloid_demo' THEN
    RAISE EXCEPTION 'Use a standalone celluloid_demo database';
  END IF;
END $$;
