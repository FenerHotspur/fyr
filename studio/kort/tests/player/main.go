// Stands in for a game, RetroArch and Steam in the Windows test: writes down how it was started and stays open until told to stop.
package main

import (
	"os"
	"strings"
	"time"
)

func main() {
	d := os.Getenv("KORT_PLAYED")
	wd, _ := os.Getwd()
	os.WriteFile(d, []byte(strings.Join(os.Args, "|")+"|"+wd), 0o644)
	if len(os.Args) > 1 && strings.HasPrefix(os.Args[1], "steam:") {
		return
	}
	for i := 0; i < 300; i++ {
		if _, e := os.Stat(d + ".stop"); e == nil {
			return
		}
		time.Sleep(100 * time.Millisecond)
	}
}
