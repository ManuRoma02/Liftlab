//! Rust port of src.lib.searchUtils.getExerciseSearchScore (src/lib/searchUtils.ts:167).

use napi::bindgen_prelude::*;
use napi::JsString;
use napi_derive::napi;

const NFD_LATIN_MAP: &[(u32, u8)] = &[
    (0x00c0, b'a'), (0x00c1, b'a'), (0x00c2, b'a'), (0x00c3, b'a'), (0x00c4, b'a'), (0x00c5, b'a'),
    (0x00c7, b'c'), (0x00c8, b'e'), (0x00c9, b'e'), (0x00ca, b'e'), (0x00cb, b'e'),
    (0x00cc, b'i'), (0x00cd, b'i'), (0x00ce, b'i'), (0x00cf, b'i'), (0x00d1, b'n'),
    (0x00d2, b'o'), (0x00d3, b'o'), (0x00d4, b'o'), (0x00d5, b'o'), (0x00d6, b'o'),
    (0x00d9, b'u'), (0x00da, b'u'), (0x00db, b'u'), (0x00dc, b'u'), (0x00dd, b'y'),
    (0x00e0, b'a'), (0x00e1, b'a'), (0x00e2, b'a'), (0x00e3, b'a'), (0x00e4, b'a'), (0x00e5, b'a'),
    (0x00e7, b'c'), (0x00e8, b'e'), (0x00e9, b'e'), (0x00ea, b'e'), (0x00eb, b'e'),
    (0x00ec, b'i'), (0x00ed, b'i'), (0x00ee, b'i'), (0x00ef, b'i'), (0x00f1, b'n'),
    (0x00f2, b'o'), (0x00f3, b'o'), (0x00f4, b'o'), (0x00f5, b'o'), (0x00f6, b'o'),
    (0x00f9, b'u'), (0x00fa, b'u'), (0x00fb, b'u'), (0x00fc, b'u'), (0x00fd, b'y'), (0x00ff, b'y'),
    (0x0100, b'a'), (0x0101, b'a'), (0x0102, b'a'), (0x0103, b'a'), (0x0104, b'a'), (0x0105, b'a'),
    (0x0106, b'c'), (0x0107, b'c'), (0x0108, b'c'), (0x0109, b'c'), (0x010a, b'c'), (0x010b, b'c'),
    (0x010c, b'c'), (0x010d, b'c'), (0x010e, b'd'), (0x010f, b'd'),
    (0x0112, b'e'), (0x0113, b'e'), (0x0114, b'e'), (0x0115, b'e'), (0x0116, b'e'), (0x0117, b'e'),
    (0x0118, b'e'), (0x0119, b'e'), (0x011a, b'e'), (0x011b, b'e'),
    (0x011c, b'g'), (0x011d, b'g'), (0x011e, b'g'), (0x011f, b'g'), (0x0120, b'g'), (0x0121, b'g'),
    (0x0122, b'g'), (0x0123, b'g'), (0x0124, b'h'), (0x0125, b'h'),
    (0x0128, b'i'), (0x0129, b'i'), (0x012a, b'i'), (0x012b, b'i'), (0x012c, b'i'), (0x012d, b'i'),
    (0x012e, b'i'), (0x012f, b'i'), (0x0130, b'i'),
    (0x0134, b'j'), (0x0135, b'j'), (0x0136, b'k'), (0x0137, b'k'),
    (0x0139, b'l'), (0x013a, b'l'), (0x013b, b'l'), (0x013c, b'l'), (0x013d, b'l'), (0x013e, b'l'),
    (0x0143, b'n'), (0x0144, b'n'), (0x0145, b'n'), (0x0146, b'n'), (0x0147, b'n'), (0x0148, b'n'),
    (0x014c, b'o'), (0x014d, b'o'), (0x014e, b'o'), (0x014f, b'o'), (0x0150, b'o'), (0x0151, b'o'),
    (0x0154, b'r'), (0x0155, b'r'), (0x0156, b'r'), (0x0157, b'r'), (0x0158, b'r'), (0x0159, b'r'),
    (0x015a, b's'), (0x015b, b's'), (0x015c, b's'), (0x015d, b's'), (0x015e, b's'), (0x015f, b's'),
    (0x0160, b's'), (0x0161, b's'), (0x0162, b't'), (0x0163, b't'), (0x0164, b't'), (0x0165, b't'),
    (0x0168, b'u'), (0x0169, b'u'), (0x016a, b'u'), (0x016b, b'u'), (0x016c, b'u'), (0x016d, b'u'),
    (0x016e, b'u'), (0x016f, b'u'), (0x0170, b'u'), (0x0171, b'u'), (0x0172, b'u'), (0x0173, b'u'),
    (0x0174, b'w'), (0x0175, b'w'), (0x0176, b'y'), (0x0177, b'y'), (0x0178, b'y'),
    (0x0179, b'z'), (0x017a, b'z'), (0x017b, b'z'), (0x017c, b'z'), (0x017d, b'z'), (0x017e, b'z'),
    (0x01a0, b'o'), (0x01a1, b'o'), (0x01af, b'u'), (0x01b0, b'u'),
    (0x01cd, b'a'), (0x01ce, b'a'), (0x01cf, b'i'), (0x01d0, b'i'), (0x01d1, b'o'), (0x01d2, b'o'),
    (0x01d3, b'u'), (0x01d4, b'u'), (0x01d5, b'u'), (0x01d6, b'u'), (0x01d7, b'u'), (0x01d8, b'u'),
    (0x01d9, b'u'), (0x01da, b'u'), (0x01db, b'u'), (0x01dc, b'u'),
    (0x01de, b'a'), (0x01df, b'a'), (0x01e0, b'a'), (0x01e1, b'a'),
    (0x01e6, b'g'), (0x01e7, b'g'), (0x01e8, b'k'), (0x01e9, b'k'),
    (0x01ea, b'o'), (0x01eb, b'o'), (0x01ec, b'o'), (0x01ed, b'o'),
    (0x01f0, b'j'), (0x01f4, b'g'), (0x01f5, b'g'), (0x01f8, b'n'), (0x01f9, b'n'),
    (0x01fa, b'a'), (0x01fb, b'a'),
    (0x0200, b'a'), (0x0201, b'a'), (0x0202, b'a'), (0x0203, b'a'),
    (0x0204, b'e'), (0x0205, b'e'), (0x0206, b'e'), (0x0207, b'e'),
    (0x0208, b'i'), (0x0209, b'i'), (0x020a, b'i'), (0x020b, b'i'),
    (0x020c, b'o'), (0x020d, b'o'), (0x020e, b'o'), (0x020f, b'o'),
    (0x0210, b'r'), (0x0211, b'r'), (0x0212, b'r'), (0x0213, b'r'),
    (0x0214, b'u'), (0x0215, b'u'), (0x0216, b'u'), (0x0217, b'u'),
    (0x0218, b's'), (0x0219, b's'), (0x021a, b't'), (0x021b, b't'),
    (0x021e, b'h'), (0x021f, b'h'),
    (0x0226, b'a'), (0x0227, b'a'), (0x0228, b'e'), (0x0229, b'e'),
    (0x022a, b'o'), (0x022b, b'o'), (0x022c, b'o'), (0x022d, b'o'),
    (0x022e, b'o'), (0x022f, b'o'), (0x0230, b'o'), (0x0231, b'o'),
    (0x0232, b'y'), (0x0233, b'y'),
    (0x212a, b'k'), (0x212b, b'a'),
];

#[inline]
fn nfd_latin_ascii(c: char) -> Option<u8> {
    let cp = c as u32;
    if (0x1e00..=0x1ef9).contains(&cp) {
        return match cp {
            0x1e00..=0x1e01 | 0x1e9a | 0x1ea0..=0x1eb7 => Some(b'a'),
            0x1e02..=0x1e07 => Some(b'b'),
            0x1e08..=0x1e09 => Some(b'c'),
            0x1e0a..=0x1e13 => Some(b'd'),
            0x1e14..=0x1e1d | 0x1eb8..=0x1ec7 => Some(b'e'),
            0x1e1e..=0x1e1f => Some(b'f'),
            0x1e20..=0x1e21 => Some(b'g'),
            0x1e22..=0x1e2b | 0x1e96 => Some(b'h'),
            0x1e2c..=0x1e2f | 0x1ec8..=0x1ecb => Some(b'i'),
            0x1e30..=0x1e35 => Some(b'k'),
            0x1e36..=0x1e3d => Some(b'l'),
            0x1e3e..=0x1e43 => Some(b'm'),
            0x1e44..=0x1e4b => Some(b'n'),
            0x1e4c..=0x1e53 | 0x1ecc..=0x1ee3 => Some(b'o'),
            0x1e54..=0x1e57 => Some(b'p'),
            0x1e58..=0x1e5f => Some(b'r'),
            0x1e60..=0x1e69 => Some(b's'),
            0x1e6a..=0x1e71 | 0x1e97 => Some(b't'),
            0x1e72..=0x1e7b | 0x1ee4..=0x1ef1 => Some(b'u'),
            0x1e7c..=0x1e7f => Some(b'v'),
            0x1e80..=0x1e89 | 0x1e98 => Some(b'w'),
            0x1e8a..=0x1e8d => Some(b'x'),
            0x1e8e..=0x1e8f | 0x1e99 | 0x1ef2..=0x1ef9 => Some(b'y'),
            0x1e90..=0x1e95 => Some(b'z'),
            _ => None,
        };
    }
    NFD_LATIN_MAP
        .binary_search_by_key(&cp, |&(k, _)| k)
        .ok()
        .map(|idx| NFD_LATIN_MAP[idx].1)
}

#[inline]
fn normalize_append(input: &str, out: &mut Vec<u8>) {
    if input.is_ascii() {
        for &b in input.as_bytes() {
            if b.is_ascii_alphanumeric() {
                out.push(b.to_ascii_lowercase());
            } else if !out.is_empty() && *out.last().unwrap() != b' ' {
                out.push(b' ');
            }
        }
        return;
    }

    for c in input.chars() {
        if c.is_ascii() {
            let b = c as u8;
            if b.is_ascii_alphanumeric() {
                out.push(b.to_ascii_lowercase());
            } else if !out.is_empty() && *out.last().unwrap() != b' ' {
                out.push(b' ');
            }
        } else if ('\u{0300}'..='\u{036f}').contains(&c) {
            continue;
        } else if let Some(b) = nfd_latin_ascii(c) {
            out.push(b);
        } else if !out.is_empty() && *out.last().unwrap() != b' ' {
            out.push(b' ');
        }
    }
}

#[inline]
fn trim_trailing_space(out: &mut Vec<u8>) {
    if out.last() == Some(&b' ') {
        out.pop();
    }
}

#[inline]
fn as_ascii_str(buf: &[u8]) -> &str {
    // SAFETY: buf only contains ASCII [a-z0-9 ]
    unsafe { std::str::from_utf8_unchecked(buf) }
}

#[inline]
fn token_translation(token: &str) -> Option<&'static str> {
    match token {
        "panca" | "panche" | "piana" | "piane" => Some("bench"),
        "inclinata" | "inclinato" => Some("incline"),
        "declinata" | "declinato" => Some("decline"),
        "stacco" | "stacchi" | "dl" => Some("deadlift"),
        "rumeno" | "rumeni" => Some("romanian"),
        "trazioni" => Some("pull up chin up"),
        "sbarra" => Some("pull up"),
        "spinte" | "spinta" | "avanti" | "press" => Some("press"),
        "croci" => Some("fly crossover"),
        "apertura" | "aperture" => Some("fly"),
        "alzate" | "alzata" => Some("raise"),
        "laterali" | "laterale" => Some("lateral"),
        "frontali" | "frontale" => Some("front"),
        "posteriori" | "posteriore" => Some("rear"),
        "rematore" | "rematori" | "pulley" => Some("row"),
        "piegamenti" | "flessioni" => Some("push up"),
        "lento" => Some("shoulder press"),
        "military" => Some("military overhead press"),
        "polpacci" | "polpaccio" => Some("calves calf"),
        "addome" | "addominali" => Some("core abs"),
        "core" => Some("core"),
        "glutei" | "gluteo" => Some("glutes glute"),
        "femorali" | "femorale" => Some("hamstrings"),
        "quadricipiti" | "quadricipite" => Some("quads quadriceps"),
        "bicipiti" | "bicipite" => Some("biceps curl"),
        "tricipiti" | "tricipite" => Some("triceps pushdown"),
        "petto" | "pettorali" | "pettorale" => Some("chest"),
        "dorso" | "dorsali" | "dorsale" => Some("back lats"),
        "schiena" => Some("back"),
        "spalle" | "spalla" | "deltoidi" | "deltoide" => Some("shoulders delts"),
        "gambe" | "gamba" | "leg" => Some("legs"),
        "braccia" | "braccio" => Some("arms"),
        "bilanciere" | "bilancieri" | "bb" => Some("barbell"),
        "manubri" | "manubrio" | "db" => Some("dumbbell"),
        "cavi" | "cavo" => Some("cable"),
        "macchina" | "macchine" | "macchinario" | "macchinari" => Some("machine"),
        "corpo" | "libero" => Some("bodyweight"),
        "elastici" | "elastico" | "fascia" | "fasce" => Some("bands"),
        "affondi" | "affondo" => Some("lunge"),
        "squat" | "sq" => Some("squat"),
        "dip" | "parallele" => Some("dip"),
        "french" => Some("skullcrusher triceps"),
        "curl" => Some("curl"),
        "rdl" => Some("romanian deadlift"),
        "ohp" => Some("overhead press"),
        "bp" => Some("bench press"),
        _ => None,
    }
}

#[inline]
fn fuzzy_score_normalized(q: &str, t: &str) -> f64 {
    if q.is_empty() {
        return 1.0;
    }
    if t.is_empty() {
        return 0.0;
    }
    if t == q {
        return 100.0;
    }
    if t.starts_with(q) {
        return 80.0;
    }
    if t.contains(q) {
        return 60.0;
    }
    let mut token_count = 0usize;
    let mut all_match = true;
    for tok in q.split(' ') {
        if tok.is_empty() {
            continue;
        }
        token_count += 1;
        if !t.contains(tok) {
            all_match = false;
            break;
        }
    }
    if token_count > 1 && all_match {
        return 50.0;
    }

    let qb = q.as_bytes();
    let mut qi = 0usize;
    for &tb in t.as_bytes() {
        if tb == qb[qi] {
            qi += 1;
            if qi == qb.len() {
                return 20.0;
            }
        }
    }
    0.0
}

#[inline]
fn push_norm_part(part: &str, buf: &mut Vec<u8>) {
    if part.is_empty() {
        return;
    }
    if !buf.is_empty() && *buf.last().unwrap() != b' ' {
        buf.push(b' ');
    }
    normalize_append(part, buf);
}

#[inline]
fn read_opt_str_prop(obj: &Object<'_>, key: &str, buf: &mut Vec<u8>, capture_raw: bool) -> Option<String> {
    let val: Unknown<'_> = obj.get(key).ok().flatten()?;
    if val.get_type().ok()? != ValueType::String {
        return None;
    }
    let js_str = val.coerce_to_string().ok()?;
    let utf8 = js_str.into_utf8().ok()?;
    let s = utf8.as_str().ok()?;
    normalize_append(s, buf);
    if capture_raw {
        Some(s.to_owned())
    } else {
        None
    }
}

#[inline]
fn append_opt_prop(obj: &Object<'_>, key: &str, buf: &mut Vec<u8>) -> Option<String> {
    let val: Unknown<'_> = obj.get(key).ok().flatten()?;
    if val.get_type().ok()? != ValueType::String {
        return None;
    }
    let js_str = val.coerce_to_string().ok()?;
    let utf8 = js_str.into_utf8().ok()?;
    let s = utf8.as_str().ok()?;
    push_norm_part(s, buf);
    None
}

#[inline]
fn read_raw_str_prop(obj: &Object<'_>, key: &str) -> Option<String> {
    let val: Unknown<'_> = obj.get(key).ok().flatten()?;
    if val.get_type().ok()? != ValueType::String {
        return None;
    }
    let js_str = val.coerce_to_string().ok()?;
    let utf8 = js_str.into_utf8().ok()?;
    utf8.as_str().ok().map(str::to_owned)
}

#[inline]
fn append_opt_str_array(env: &Env, obj: &Object<'_>, key: &str, buf: &mut Vec<u8>) {
    let Some(val) = obj.get::<Unknown>(key).ok().flatten() else {
        return;
    };
    if !val.is_array().unwrap_or(false) {
        return;
    }
    let Ok(arr) = (unsafe { Object::from_napi_value(env.raw(), val.raw()) }) else {
        return;
    };
    let Ok(len) = arr.get_array_length() else {
        return;
    };
    for i in 0..len {
        if let Ok(item) = arr.get_element::<Unknown>(i)
            && item.get_type().ok() == Some(ValueType::String)
            && let Ok(js_str) = item.coerce_to_string()
            && let Ok(utf8) = js_str.into_utf8()
            && let Ok(s) = utf8.as_str()
        {
            push_norm_part(s, buf);
        }
    }
}

#[napi(js_name = "getExerciseSearchScore", catch_unwind)]
pub fn get_exercise_search_score(
    env: Env,
    query: Option<JsString>,
    ex: Object,
    t: Option<Unknown>,
) -> Result<f64> {
    let mut q_buf = Vec::with_capacity(64);
    if let Some(q_js) = query
        && let Ok(q_utf8) = q_js.into_utf8()
        && let Ok(qs) = q_utf8.as_str()
    {
        normalize_append(qs, &mut q_buf);
        trim_trailing_space(&mut q_buf);
    }
    if q_buf.is_empty() {
        return Ok(1.0);
    }
    let q = as_ascii_str(&q_buf);

    let mut title_buf = Vec::with_capacity(64);
    let raw_title_str = read_opt_str_prop(&ex, "title", &mut title_buf, t.is_some());
    trim_trailing_space(&mut title_buf);
    let title = as_ascii_str(&title_buf);

    let t_fn: Option<Function<String, String>> = match t {
        Some(ref u) if u.get_type().ok() == Some(ValueType::Function) => {
            unsafe { Function::from_napi_value(env.raw(), u.raw()) }.ok()
        }
        _ => None,
    };

    let mut trans_buf = Vec::new();
    let raw_translated_title = if let Some(ref f) = t_fn {
        let arg = raw_title_str.clone().unwrap_or_default();
        f.call(arg).ok()
    } else {
        None
    };
    if let Some(ref tt) = raw_translated_title {
        trans_buf.reserve(tt.len());
        normalize_append(tt, &mut trans_buf);
        trim_trailing_space(&mut trans_buf);
    }
    let translated_title = as_ascii_str(&trans_buf);

    // 1. Exact title match
    if title == q || (!translated_title.is_empty() && translated_title == q) {
        return Ok(100.0);
    }

    // 2. Title starts with query
    if title.starts_with(q) || (!translated_title.is_empty() && translated_title.starts_with(q)) {
        return Ok(92.0);
    }

    // 3. Any word in title starts with query
    if title.split(' ').any(|w| w.starts_with(q)) {
        return Ok(88.0);
    }
    if !translated_title.is_empty() && translated_title.split(' ').any(|w| w.starts_with(q)) {
        return Ok(86.0);
    }

    // 4 (title part). Acronym / mapped keyword title lookup
    let q_translation = token_translation(q);
    if let Some(expansion) = q_translation {
        if title.contains(expansion)
            || (!translated_title.is_empty() && translated_title.contains(expansion))
        {
            return Ok(85.0);
        }
        if expansion.split(' ').all(|tok| title.contains(tok)) {
            return Ok(82.0);
        }
        if expansion.split(' ').any(|tok| title.contains(tok)) {
            return Ok(78.0);
        }
    } else if title.contains(q) || (!translated_title.is_empty() && translated_title.contains(q)) {
        // 5. Title contains query substring (safe early exit when q is not in TOKEN_TRANSLATIONS)
        return Ok(78.0);
    }

    // Build haystack only when title fast paths didn't return
    let mut hay_buf = Vec::with_capacity(title_buf.len() + 128);
    if !title_buf.is_empty() {
        hay_buf.extend_from_slice(&title_buf);
    }
    append_opt_prop(&ex, "category", &mut hay_buf);
    append_opt_prop(&ex, "type", &mut hay_buf);
    append_opt_prop(&ex, "equipment", &mut hay_buf);
    append_opt_prop(&ex, "targetMuscle", &mut hay_buf);
    append_opt_str_array(&env, &ex, "muscleFocus", &mut hay_buf);
    append_opt_str_array(&env, &ex, "secondaryMuscles", &mut hay_buf);

    if let Some(ref f) = t_fn {
        if let Some(ref tt) = raw_translated_title
            && !tt.is_empty()
            && raw_title_str.as_deref() != Some(tt.as_str())
        {
            push_norm_part(tt, &mut hay_buf);
        }
        if let Some(cat) = read_raw_str_prop(&ex, "category")
            && !cat.is_empty()
            && let Ok(tc) = f.call(cat.to_lowercase())
            && !tc.is_empty()
            && tc != cat
        {
            push_norm_part(&tc, &mut hay_buf);
        }
        if let Some(eq) = read_raw_str_prop(&ex, "equipment")
            && !eq.is_empty()
            && let Ok(te) = f.call(eq.to_lowercase())
            && !te.is_empty()
            && te != eq
        {
            push_norm_part(&te, &mut hay_buf);
        }
    }

    trim_trailing_space(&mut hay_buf);
    let haystack = as_ascii_str(&hay_buf);

    // 4 (haystack fallback)
    if let Some(expansion) = q_translation {
        if expansion.split(' ').any(|tok| haystack.contains(tok)) {
            return Ok(70.0);
        }
        if title.contains(q) || (!translated_title.is_empty() && translated_title.contains(q)) {
            return Ok(78.0);
        }
    }

    // 6. Token-based expansion
    if q.split(' ').any(|s| !s.is_empty()) {
        let token_matched_title = q.split(' ').filter(|s| !s.is_empty()).all(|tok| {
            if title.contains(tok) || (!translated_title.is_empty() && translated_title.contains(tok)) {
                return true;
            }
            if let Some(exp) = token_translation(tok) {
                return exp.split(' ').any(|alt| {
                    title.contains(alt)
                        || (!translated_title.is_empty() && translated_title.contains(alt))
                });
            }
            false
        });
        if token_matched_title {
            return Ok(76.0);
        }

        let token_matched_haystack = q.split(' ').filter(|s| !s.is_empty()).all(|tok| {
            if haystack.contains(tok) {
                return true;
            }
            if let Some(exp) = token_translation(tok) {
                return exp.split(' ').any(|alt| haystack.contains(alt));
            }
            false
        });
        if token_matched_haystack {
            return Ok(68.0);
        }
    }

    // 7. Standard full haystack match
    let raw_score = fuzzy_score_normalized(q, haystack);
    Ok(if raw_score > 0.0 { raw_score } else { 0.0 })
}
