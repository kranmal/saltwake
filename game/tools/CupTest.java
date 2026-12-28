package app.saltwake;
/** PC check of the championship's scoring and saving. Run by cup_test.ps1. */
public class CupTest { static int bad = 0;
  static void is(String n, Object a, Object b) { if (!String.valueOf(a).equals(String.valueOf(b))) { bad++; System.out.println("WRONG " + n + ": " + a + " not " + b); } }
  public static void main(String[] x) { Menus.Cup c = new Menus.Cup(); c.craft = 2; c.level = 1; is("empty", c.write(), "2|1"); c.rounds.add("30124567"); c.rounds.add("03124567"); int[] p = c.points(); is("you", p[0], 18); is("rival 3", p[3], 18); is("tie goes to the latest round", c.standing()[0], 0); is("last round", c.last(3), 8); is("sum", java.util.Arrays.stream(p).sum(), 78);
    Menus.Cup d = Menus.Cup.read(c.write()); is("saved and read back", d.write(), c.write()); is("next course", d.round(), 2);
    for (String s : new String[]{"", "x", "1", "1|1|0123456", "1|1|01234566", "a|b"}) is("rejects " + s, Menus.Cup.read(s), null);
    d.rounds.add("76543210"); d.rounds.add("76543210"); is("done", d.done(), 4); is("stays on the last course", d.round(), 3); is("four rounds read back", Menus.Cup.read(d.write()).done(), 4); System.out.println(bad == 0 ? "championship: all right" : bad + " wrong"); } }
