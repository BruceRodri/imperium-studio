-- Refresh PostgREST's cached function metadata after the initial admin RPC exists.
notify pgrst, 'reload schema';
