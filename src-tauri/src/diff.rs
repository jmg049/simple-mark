// Myers diff engine — lifted from leabharlann-string/src/diff.rs.
// Only the types and impl needed for diff_documents are included.
// No external crate dependencies; only std.

use std::fmt::{self, Display};

#[derive(Debug, Clone, Default)]
pub enum Granularity {
    Char,
    Word,
    #[default]
    Line,
}

impl Granularity {
    pub fn from_str(s: &str) -> Self {
        match s {
            "char" => Self::Char,
            "word" => Self::Word,
            _ => Self::Line,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Edit<'a> {
    Equal(&'a str),
    Insert(&'a str),
    Delete(&'a str),
}

#[derive(Clone)]
struct Token<'a> {
    text: &'a str,
}

impl<'a> Display for Token<'a> {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        self.text.fmt(f)
    }
}

fn tokenize<'a>(s: &'a str, g: &Granularity, out: &mut Vec<Token<'a>>) {
    match g {
        Granularity::Char => {
            let mut iter = s.char_indices().peekable();
            while let Some((i, _)) = iter.next() {
                let next_i = iter.peek().map_or(s.len(), |(j, _)| *j);
                out.push(Token {
                    text: &s[i..next_i],
                });
            }
        }
        Granularity::Word => {
            let mut start = 0;
            for (i, ch) in s.char_indices() {
                if ch.is_whitespace() || ch.is_ascii_punctuation() {
                    if start != i {
                        out.push(Token { text: &s[start..i] });
                    }
                    out.push(Token {
                        text: &s[i..i + ch.len_utf8()],
                    });
                    start = i + ch.len_utf8();
                }
            }
            if start < s.len() {
                out.push(Token { text: &s[start..] });
            }
        }
        Granularity::Line => {
            let mut start = 0;
            for (i, c) in s.char_indices() {
                if c == '\n' {
                    out.push(Token {
                        text: &s[start..=i],
                    });
                    start = i + 1;
                }
            }
            if start < s.len() {
                out.push(Token { text: &s[start..] });
            }
        }
    }
}

mod util {
    pub fn common_prefix_suffix(a: &str, b: &str, by_line: bool) -> (usize, usize) {
        if by_line {
            let mut pre = 0;
            for (la, lb) in a.split_inclusive('\n').zip(b.split_inclusive('\n')) {
                if la == lb {
                    pre += la.len();
                } else {
                    break;
                }
            }
            let a_lines: Vec<&str> = a.split_inclusive('\n').collect();
            let b_lines: Vec<&str> = b.split_inclusive('\n').collect();
            let mut suf = 0;
            for (la, lb) in a_lines.iter().rev().zip(b_lines.iter().rev()) {
                if la == lb {
                    suf += la.len();
                } else {
                    break;
                }
            }
            (pre, suf)
        } else {
            let pre = a
                .chars()
                .zip(b.chars())
                .take_while(|(x, y)| x == y)
                .map(|(c, _)| c.len_utf8())
                .sum::<usize>();
            let mut suf = 0;
            let mut ac = a.chars().rev();
            let mut bc = b.chars().rev();
            while let (Some(x), Some(y)) = (ac.next(), bc.next()) {
                if pre + suf >= a.len() || pre + suf >= b.len() {
                    break;
                }
                if x != y {
                    break;
                }
                suf += x.len_utf8();
            }
            (pre, suf)
        }
    }
}

pub struct MyersDiffer;

impl MyersDiffer {
    fn diff_tokens<'a>(a: &[Token<'a>], b: &[Token<'a>]) -> Vec<Edit<'a>> {
        let (n, m) = (a.len() as isize, b.len() as isize);
        if n == 0 {
            return b.iter().map(|t| Edit::Insert(t.text)).collect();
        }
        if m == 0 {
            return a.iter().map(|t| Edit::Delete(t.text)).collect();
        }

        let max_d = n + m;
        let offset = max_d;
        let len_v = (2 * max_d + 1) as usize;
        let mut v = vec![-1isize; len_v];
        v[offset as usize] = 0;
        let mut trace = Vec::<Vec<isize>>::new();

        for d in 0..=max_d {
            let mut v_next = v.clone();
            for k in (-d..=d).step_by(2) {
                let idx = (offset + k) as usize;
                let left = if idx == 0 { -1 } else { v[idx - 1] };
                let right = if idx + 1 < v.len() { v[idx + 1] } else { -1 };
                let (x_start, _down) = match (left >= 0, right >= 0) {
                    (false, false) => continue,
                    (false, true) => (right, true),
                    (true, false) => (left + 1, false),
                    (true, true) => {
                        if left < right {
                            (right, true)
                        } else {
                            (left + 1, false)
                        }
                    }
                };
                let mut x = x_start;
                let mut y = x - k;
                while x < n && y < m && a[x as usize].text == b[y as usize].text {
                    x += 1;
                    y += 1;
                }
                v_next[idx] = x;
                if x >= n && y >= m {
                    trace.push(v_next);
                    return Self::backtrack(a, b, trace, d, offset);
                }
            }
            trace.push(v_next.clone());
            v = v_next;
        }
        unreachable!()
    }

    fn backtrack<'a>(
        a: &[Token<'a>],
        b: &[Token<'a>],
        trace: Vec<Vec<isize>>,
        max_d: isize,
        offset: isize,
    ) -> Vec<Edit<'a>> {
        let mut edits_rev = Vec::<Edit<'a>>::new();
        let (mut x, mut y) = (a.len() as isize, b.len() as isize);

        for d in (1..=max_d as usize).rev() {
            let v_prev = &trace[d - 1];
            let k = x - y;
            let insertion = k == -(d as isize)
                || (k != d as isize && {
                    let left = if (offset + k - 1) >= 0 && (offset + k - 1) < v_prev.len() as isize
                    {
                        v_prev[(offset + k - 1) as usize]
                    } else {
                        -1
                    };
                    let right = if (offset + k + 1) >= 0 && (offset + k + 1) < v_prev.len() as isize
                    {
                        v_prev[(offset + k + 1) as usize]
                    } else {
                        -1
                    };
                    left < right
                });

            let k_prev = if insertion { k + 1 } else { k - 1 };
            let x_prev = {
                let idx = (offset + k_prev) as usize;
                if idx < v_prev.len() {
                    v_prev[idx]
                } else {
                    0
                }
            };
            let y_prev = x_prev - k_prev;

            while x > x_prev && y > y_prev {
                if x == 0 || y == 0 {
                    break;
                }
                edits_rev.push(Edit::Equal(a[(x - 1) as usize].text));
                x -= 1;
                y -= 1;
            }
            if insertion {
                if y_prev >= 0 {
                    edits_rev.push(Edit::Insert(b[y_prev as usize].text));
                }
            } else if x_prev >= 0 {
                edits_rev.push(Edit::Delete(a[x_prev as usize].text));
            }
            x = x_prev;
            y = y_prev;
        }
        edits_rev.reverse();
        edits_rev
    }

    pub fn diff<'a>(&self, a: &'a str, b: &'a str, g: Granularity) -> Vec<Edit<'a>> {
        if a == b {
            return vec![Edit::Equal(a)];
        }
        let (pre, suf) = util::common_prefix_suffix(a, b, matches!(g, Granularity::Line));
        let (mut ta, mut tb) = (Vec::new(), Vec::new());
        tokenize(&a[pre..a.len() - suf], &g, &mut ta);
        tokenize(&b[pre..b.len() - suf], &g, &mut tb);
        let mut edits = Vec::<Edit<'a>>::new();
        if pre > 0 {
            edits.push(Edit::Equal(&a[..pre]));
        }
        edits.extend(Self::diff_tokens(&ta, &tb));
        if suf > 0 {
            edits.push(Edit::Equal(&a[a.len() - suf..]));
        }
        edits
    }
}

// Convert a diff edit list to a CriticMarkup-annotated string.
// Consecutive same-type edits are coalesced; adjacent Delete+Insert pairs
// are rendered as substitutions {~~old~>new~~}.
pub fn edits_to_critic(edits: &[Edit<'_>]) -> String {
    enum Run {
        Eq(String),
        Ins(String),
        Del(String),
    }

    let mut runs: Vec<Run> = Vec::new();
    for edit in edits {
        match edit {
            Edit::Equal(s) => {
                if let Some(Run::Eq(prev)) = runs.last_mut() {
                    prev.push_str(s);
                } else {
                    runs.push(Run::Eq(s.to_string()));
                }
            }
            Edit::Insert(s) => {
                if let Some(Run::Ins(prev)) = runs.last_mut() {
                    prev.push_str(s);
                } else {
                    runs.push(Run::Ins(s.to_string()));
                }
            }
            Edit::Delete(s) => {
                if let Some(Run::Del(prev)) = runs.last_mut() {
                    prev.push_str(s);
                } else {
                    runs.push(Run::Del(s.to_string()));
                }
            }
        }
    }

    let mut out = String::new();
    let mut i = 0;
    while i < runs.len() {
        match &runs[i] {
            Run::Eq(s) => {
                out.push_str(s);
                i += 1;
            }
            Run::Del(d) => {
                if i + 1 < runs.len() {
                    if let Run::Ins(ins) = &runs[i + 1] {
                        out.push_str(&format!("{{~~{}~>{}~~}}", d, ins));
                        i += 2;
                        continue;
                    }
                }
                out.push_str(&format!("{{--{}--}}", d));
                i += 1;
            }
            Run::Ins(s) => {
                out.push_str(&format!("{{++{}++}}", s));
                i += 1;
            }
        }
    }
    out
}
