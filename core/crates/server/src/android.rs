use std::path::PathBuf;
use std::thread;

use crate::paths::Paths;
use crate::{Config, Edition, run_tcp};
use nuvo_crypto::FileKeyStore;
use nuvo_fetch::tools::ToolEnv;
use nuvo_lastfm::LASTFM_URL;
use nuvo_listenbrainz::LISTENBRAINZ_URL;
use nuvo_lyrics::{AMLL_URL, LRCLIB_URL};
use nuvo_recognize::{Pace, SHAZAM_URL};

const CORE_PORT: u16 = 17777;

pub fn start(root: String, token: String) -> Result<String, String> {
    if token.len() != 64 || !token.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return Err("the Android core token is malformed".into());
    }
    let paths = Paths::under(&PathBuf::from(root));
    if let Err(error) = crate::logging::init(&paths.log) {
        eprintln!(
            "nuvo-core: cannot open log {}: {error}",
            paths.log.display()
        );
    }
    let key_file = paths.db.with_file_name("master.key");
    let config = Config {
        paths,
        edition: Edition::Plain,
        token: token.clone(),
        lrclib_url: LRCLIB_URL.into(),
        amll_url: AMLL_URL.into(),
        shazam_url: SHAZAM_URL.into(),
        lastfm_url: LASTFM_URL.into(),
        listenbrainz_url: LISTENBRAINZ_URL.into(),
        pace: Pace::SHAZAM,
        exit_on_stdin_eof: false,
        net_rewrite: None,
        env: ToolEnv::from_process(),
        tools_url: None,
        test: Default::default(),
    };
    let runtime = tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()
        .map_err(|error| format!("cannot start the Android runtime: {error}"))?;
    let listener = runtime
        .block_on(tokio::net::TcpListener::bind(("127.0.0.1", CORE_PORT)))
        .map_err(|error| format!("cannot bind the Android core listener: {error}"))?;
    thread::Builder::new()
        .name("nuvo-core".into())
        .spawn(move || {
            if let Err(error) = runtime.block_on(run_tcp(
                listener,
                config,
                Box::new(FileKeyStore::new(key_file)),
            )) {
                eprintln!("nuvo-core: Android core stopped: {error}");
            }
        })
        .map_err(|error| format!("cannot start the Android core thread: {error}"))?;
    Ok(format!("http://127.0.0.1:{CORE_PORT}/_nuvo/{token}"))
}

#[unsafe(no_mangle)]
pub extern "system" fn Java_quest_nuvo_Nuvo_NuvoRuntimePlugin_startCore<'local>(
    mut env: jni::JNIEnv<'local>,
    _this: jni::objects::JObject<'local>,
    root: jni::objects::JString<'local>,
    token: jni::objects::JString<'local>,
) -> jni::sys::jstring {
    let result = (|| {
        let root: String = env
            .get_string(&root)
            .map_err(|error| error.to_string())?
            .into();
        let token: String = env
            .get_string(&token)
            .map_err(|error| error.to_string())?
            .into();
        start(root, token)
    })();
    match result {
        Ok(url) => env
            .new_string(url)
            .map_or(std::ptr::null_mut(), |value| value.into_raw()),
        Err(error) => {
            let _ = env.throw_new("java/lang/IllegalStateException", error);
            std::ptr::null_mut()
        }
    }
}
