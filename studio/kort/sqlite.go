package main

// A small reader for SQLite files: one table, from start to end. Amazon Games keeps its list of installed games in such a file. Nothing is ever written to it.

import (
	"bytes"
	"encoding/binary"
	"errors"
	"os"
	"regexp"
	"strings"
)

type sqlite struct {
	b       []byte
	page    int
	use     int
	changed map[int][]byte // newer pages from the -wal file beside it
}

var be = binary.BigEndian
var errSQL = errors.New("sqlite")

func openSQL(path string) (*sqlite, error) {
	st, e := os.Stat(path)
	if e != nil || st.Size() > 256<<20 {
		return nil, errSQL
	}
	b, e := os.ReadFile(path)
	if e != nil || len(b) < 512 || !bytes.HasPrefix(b, []byte("SQLite format 3\x00")) {
		return nil, errSQL
	}
	s := &sqlite{b: b, page: int(be.Uint16(b[16:])), changed: map[int][]byte{}}
	if s.page == 1 {
		s.page = 65536
	}
	s.use = s.page - int(b[20])
	if s.page < 512 || s.use < 480 {
		return nil, errSQL
	}
	if w, e := os.ReadFile(path + "-wal"); e == nil && len(w) > 32 && be.Uint32(w)&^1 == 0x377f0682 && int(be.Uint32(w[8:])) == s.page {
		wait := map[int][]byte{}
		for i := 32; i+24+s.page <= len(w); i += 24 + s.page {
			if !bytes.Equal(w[i+8:i+16], w[16:24]) { // left from an earlier round
				break
			}
			wait[int(be.Uint32(w[i:]))] = w[i+24 : i+24+s.page]
			if be.Uint32(w[i+4:]) != 0 { // a finished change
				for k, v := range wait {
					s.changed[k] = v
				}
				wait = map[int][]byte{}
			}
		}
	}
	return s, nil
}

func (s *sqlite) at(n int) []byte {
	if p, ok := s.changed[n]; ok {
		return p
	}
	if n < 1 || n*s.page > len(s.b) {
		panic(errSQL)
	}
	return s.b[(n-1)*s.page : n*s.page]
}

func varint(b []byte) (v int64, n int) {
	for n = 0; n < 8; n++ {
		v = v<<7 | int64(b[n]&0x7f)
		if b[n] < 0x80 {
			return v, n + 1
		}
	}
	return v<<8 | int64(b[8]), 9
}

// walk visits the rows of a table. Values are string, int64 or nil.
func (s *sqlite) walk(n, depth int, row func([]any)) {
	if depth > 20 {
		panic(errSQL)
	}
	p := s.at(n)
	h := p
	if n == 1 {
		h = p[100:]
	}
	cells := int(be.Uint16(h[3:]))
	switch h[0] {
	case 5:
		for i := 0; i < cells; i++ {
			s.walk(int(be.Uint32(p[be.Uint16(h[12+2*i:]):])), depth+1, row)
		}
		s.walk(int(be.Uint32(h[8:])), depth+1, row)
	case 13:
		for i := 0; i < cells; i++ {
			c := p[be.Uint16(h[8+2*i:]):]
			size, a := varint(c)
			_, b := varint(c[a:])
			c = c[a+b:]
			if size < 0 || size > 1<<24 {
				panic(errSQL)
			}
			max, keep := s.use-35, int(size)
			if keep > max {
				min := (s.use-12)*32/255 - 23
				keep = min + (int(size)-min)%(s.use-4)
				if keep > max {
					keep = min
				}
			}
			d := append([]byte{}, c[:keep]...)
			for next, left := 0, int(size)-keep; left > 0; {
				if next == 0 {
					next = int(be.Uint32(c[keep:]))
				}
				o := s.at(next)
				k := min(left, s.use-4)
				d = append(d, o[4:4+k]...)
				left -= k
				next = int(be.Uint32(o))
			}
			row(record(d))
		}
	default:
		panic(errSQL)
	}
}

func record(d []byte) (out []any) {
	hs, n := varint(d)
	v := d[hs:]
	for p := n; p < int(hs); {
		t, k := varint(d[p:])
		p += k
		size := 0
		switch {
		case t >= 1 && t <= 4:
			size = int(t)
		case t == 5:
			size = 6
		case t == 6 || t == 7:
			size = 8
		case t >= 12:
			size = int(t-12) / 2
		}
		x := v[:size]
		v = v[size:]
		switch {
		case t == 8 || t == 9:
			out = append(out, t-8)
		case t >= 1 && t <= 6:
			i := int64(int8(x[0]))
			for _, b := range x[1:] {
				i = i<<8 | int64(b)
			}
			out = append(out, i)
		case t >= 13 && t%2 == 1:
			out = append(out, string(x))
		default:
			out = append(out, nil)
		}
	}
	return
}

var reColumn = regexp.MustCompile("^[\\s\"`\\[]*([A-Za-z0-9_]+)")

// readTable gives every row as column → value. A damaged file gives an error, never a crash.
func readTable(path, table string) (rows []map[string]any, err error) {
	defer func() {
		if recover() != nil {
			rows, err = nil, errSQL
		}
	}()
	s, e := openSQL(path)
	if e != nil {
		return nil, e
	}
	root, names := 0, []string{}
	s.walk(1, 0, func(r []any) {
		if len(r) < 5 || r[0] != "table" || r[1] != table {
			return
		}
		n, _ := r[3].(int64)
		q, _ := r[4].(string)
		root = int(n)
		depth, from := 0, strings.Index(q, "(")+1
		for i := from; i < len(q); i++ {
			switch c := q[i]; {
			case c == '(':
				depth++
			case (c == ',' || c == ')') && depth == 0:
				if m := reColumn.FindStringSubmatch(q[from:i]); m != nil {
					names = append(names, strings.ToLower(m[1]))
				}
				from = i + 1
				if c == ')' {
					i = len(q)
				}
			case c == ')':
				depth--
			}
		}
	})
	if root == 0 {
		return nil, errSQL
	}
	s.walk(root, 0, func(r []any) {
		m := map[string]any{}
		for i, v := range r {
			if i < len(names) {
				m[names[i]] = v
			}
		}
		rows = append(rows, m)
	})
	return
}
