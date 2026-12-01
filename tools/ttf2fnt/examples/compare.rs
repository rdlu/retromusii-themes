//! Compare this converter with a convttf-built .fnt:
//!   cargo run --release --example compare -- font.ttf px reference.fnt
use std::{env, fs};

fn header(d: &[u8]) -> (u16, u16, u16, u32, u32, u32) {
    let s = |o: usize| u16::from_le_bytes([d[o], d[o + 1]]);
    let i = |o: usize| u32::from_le_bytes([d[o], d[o + 1], d[o + 2], d[o + 3]]);
    (s(4), s(6), s(8), i(12), i(20), i(24))
}

fn widths(d: &[u8]) -> &[u8] {
    let (_, _, _, _, size, nbits) = header(d);
    let long = nbits >= 0xFFDB;
    let a = if long { 4 } else { 2 };
    let pos = 36 + nbits as usize;
    let pos = pos + (a - pos % a) % a + size as usize * a;
    &d[pos..pos + size as usize]
}

fn main() {
    let a: Vec<String> = env::args().collect();
    let px: u32 = a[2].parse().unwrap();
    let t = std::time::Instant::now();
    let ours = ttf2fnt::fnt(&fs::read(&a[1]).unwrap(), px, 65535).unwrap();
    let ms = t.elapsed().as_millis();
    let theirs = fs::read(&a[3]).unwrap();
    let (ho, ht) = (header(&ours), header(&theirs));
    println!("ours   maxw {} h {} asc {} first {} size {} nbits {}  ({} ms)", ho.0, ho.1, ho.2, ho.3, ho.4, ho.5, ms);
    println!("theirs maxw {} h {} asc {} first {} size {} nbits {}", ht.0, ht.1, ht.2, ht.3, ht.4, ht.5);
    if ho.3 == ht.3 && ho.4 == ht.4 {
        let (wo, wt) = (widths(&ours), widths(&theirs));
        let same = wo.iter().zip(wt).filter(|(a, b)| a == b).count();
        let near = wo.iter().zip(wt).filter(|(a, b)| a.abs_diff(**b) <= 1).count();
        println!("widths: {} of {} equal, {} within 1 px", same, wo.len(), near);
        let ascii: Vec<String> = (0x41usize..0x4B).map(|c| format!("{}/{}", wo[c - ho.3 as usize], wt[c - ht.3 as usize])).collect();
        println!("A-J ours/theirs: {}", ascii.join(" "));
    }
}
