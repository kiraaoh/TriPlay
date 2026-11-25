let authentication;
let supabaseClient;

async function authenticateTriPlay() {
  if (!window.supabase?.createClient) {
    throw new Error('Supabase client failed to load.');
  }

  const client = supabaseClient ||= window.supabase.createClient(
    supabaseConfig.url,
    supabaseConfig.publishableKey,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false
      }
    }
  );

  const { data, error } = await client.auth.getSession();
  if (error) throw error;

  if (!data.session) {
    const { data: signedIn, error: signInError } = await client.auth.signInAnonymously();
    if (signInError) throw signInError;
    if (!signedIn.session) throw new Error('Supabase did not return a session.');
  }

  return client;
}

function getTriPlayAuth() {
  authentication ??= authenticateTriPlay().catch((error) => {
    authentication = null;
    throw error;
  });
  return authentication;
}

getTriPlayAuth().catch((error) => {
  console.warn('TriPlay could not initialize Supabase authentication.', error.message);
});
