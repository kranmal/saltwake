package app.saltwake;
import android.content.Context; import android.graphics.*; import android.view.View;
/** The game's own lettering: each character is a few thick strokes on a grid 100 high. */
final class Type {
  static final String[] SRC = {
    "A140 M13 100V51A38 38 0 0 1 51 13H127V100M13 63H127", "B140 M13 0V100M13 13H108.5A18.5 18.5 0 0 1 108.5 50H13M108.5 50A18.5 18.5 0 0 1 108.5 87H13", "C130 M130 13H50A37 37 0 0 0 50 87H130", "D140 M13 0V100M13 13H90A37 37 0 0 1 90 87H13", "E130 M130 13H50A37 37 0 0 0 50 87H130M13 50H118", "F125 M13 100V50A37 37 0 0 1 50 13H125M13 55H114", "G132 M132 13H50A37 37 0 0 0 50 87H119V50H76", "H140 M13 0V100M127 0V100M13 50H127", "I26 M13 0V100", "J130 M117 0V50A37 37 0 0 1 80 87H0", "K140 M13 0V100M127 0V12A38 38 0 0 1 89 50H13M89 50A38 38 0 0 1 127 88V100", "L120 M13 0V49A38 38 0 0 0 51 87H120", "M172 M13 100V51A38 38 0 0 1 51 13H159V100M86 13V76", "N140 M13 100V13H89A38 38 0 0 1 127 51V100", "O140 M50 13H90A37 37 0 0 1 90 87H50A37 37 0 0 1 50 13Z", "P140 M13 0V100M13 13H105A22 22 0 0 1 105 57H13", "Q140 M50 13H90A37 37 0 0 1 90 87H50A37 37 0 0 1 50 13ZM88 58L126 100", "R140 M13 0V100M13 13H108.5A18.5 18.5 0 0 1 108.5 50H13M89 50A38 38 0 0 1 127 88V100", "S140 M140 13H31.5A18.5 18.5 0 0 0 31.5 50H108.5A18.5 18.5 0 0 1 108.5 87H0", "T130 M0 13H130M65 13V100", "U140 M13 0V49A38 38 0 0 0 51 87H127V0", "V140 M13 0V34L70 86L127 34V0", "W172 M13 0V49A38 38 0 0 0 51 87H159V0M86 24V87", "X140 M13 0V12A38 38 0 0 0 51 50H89A38 38 0 0 1 127 88V100M127 0V12A38 38 0 0 1 89 50H51A38 38 0 0 0 13 88V100", "Y140 M13 0V12A38 38 0 0 0 51 50H127M127 0V49A38 38 0 0 1 89 87H13", "Z140 M0 13H127L13 87H140",
    "0140 M50 13H90A37 37 0 0 1 90 87H50A37 37 0 0 1 50 13Z", "1140 M30 13H75V100", "2140 M0 13H108.5A18.5 18.5 0 0 1 108.5 50H50A37 37 0 0 0 13 87H140", "3140 M0 13H108.5A18.5 18.5 0 0 1 108.5 50H22M108.5 50A18.5 18.5 0 0 1 108.5 87H0", "4140 M13 0V62H140M106 0V100", "5140 M134 13H13V50H108.5A18.5 18.5 0 0 1 108.5 87H0", "6140 M130 13H50A37 37 0 0 0 50 87H108.5A18.5 18.5 0 0 0 108.5 50H13", "7140 M0 13H127Q76 42 76 100", "8140 M31.5 50A18.5 18.5 0 0 1 31.5 13H108.5A18.5 18.5 0 0 1 108.5 50ZM31.5 50A18.5 18.5 0 0 0 31.5 87H108.5A18.5 18.5 0 0 0 108.5 50", "9140 M10 87H90A37 37 0 0 0 90 13H31.5A18.5 18.5 0 0 0 31.5 50H127", ":26 M13 18V44M13 60V86", ".26 M13 74V100", "+100 M8 50H92M50 8V92", "-90 M8 50H82" };
  static final Path[] P = new Path[128]; static final float[] W = new float[128];
  static { for (String s : SRC) { char c = s.charAt(0); int k = s.indexOf(' '); W[c] = Float.parseFloat(s.substring(1, k)); P[c] = parse(s.substring(k+1)); } }

  /** Reads the small part of the usual path language that the letters use. */
  static Path parse(String d) { Path p = new Path(); float x = 0, y = 0; java.util.regex.Matcher m = java.util.regex.Pattern.compile("([MLHVAQZ])([^MLHVAQZ]*)").matcher(d);
    while (m.find()) { String t = m.group(2).trim(); String[] q = t.isEmpty() ? new String[0] : t.split("[ ,]+"); float[] v = new float[q.length]; for (int i = 0; i < v.length; i++) v[i] = Float.parseFloat(q[i]);
      switch (m.group(1).charAt(0)) { case 'M': p.moveTo(x = v[0], y = v[1]); break; case 'L': p.lineTo(x = v[0], y = v[1]); break; case 'H': p.lineTo(x = v[0], y); break; case 'V': p.lineTo(x, y = v[0]); break; case 'Q': p.quadTo(v[0], v[1], x = v[2], y = v[3]); break; case 'Z': p.close(); break;
        case 'A': { float r = v[0], ex = v[5], ey = v[6], dx = ex-x, dy = ey-y, l = (float)Math.hypot(dx, dy), h = (float)Math.sqrt(Math.max(0, r*r-l*l/4)); boolean sweep = v[4] > 0; float g = sweep == (v[3] > 0) ? -1 : 1, cx = (x+ex)/2 - g*h*dy/l, cy = (y+ey)/2 + g*h*dx/l; float a = (float)Math.toDegrees(Math.atan2(y-cy, x-cx)), b = (float)Math.toDegrees(Math.atan2(ey-cy, ex-cx)), w = b-a; if (sweep && w <= 0) w += 360; if (!sweep && w >= 0) w -= 360; p.arcTo(cx-r, cy-r, cx+r, cy+r, a, w, false); x = ex; y = ey; } } }
    return p; }
  static boolean known(char c) { return c < 128 && P[c] != null; }
  static float step(char q, char c) { return q == 'L' && c == 'T' ? -52 : 0; }
  /** Width in the letters' own units, 100 to the height. */
  static float width(String s) { float x = 0; char q = 0; for (int i = 0; i < s.length(); i++) { char c = Character.toUpperCase(s.charAt(i)); x += known(c) ? step(q, c)+W[c]+8 : 46; q = c; } return Math.max(0, x-8); }
  static final Paint ink = new Paint(Paint.ANTI_ALIAS_FLAG); static { ink.setStyle(Paint.Style.STROKE); ink.setStrokeJoin(Paint.Join.MITER); }
  /** al: 0 from the left, .5 centred, 1 from the right. shade: a soft dark edge for reading over the 3D picture. */
  static void draw(Canvas c, String s, float x, float top, float size, float al, int col, boolean shade) { c.save(); c.translate(x-width(s)*size/100*al, top); c.scale(size/100, size/100); if (shade) { ink.setColor(0xb0032024); ink.setStrokeWidth(40); row(c, s); } ink.setColor(col); ink.setStrokeWidth(26); row(c, s); c.restore(); }
  private static void row(Canvas c, String s) { float x = 0; char q = 0; for (int i = 0; i < s.length(); i++) { char k = Character.toUpperCase(s.charAt(i)); if (known(k)) { x += step(q, k); c.save(); c.translate(x, 0); c.drawPath(P[k], ink); c.restore(); x += W[k]+8; } else x += 46; q = k; } }

  /** A line or a stack of lines in the lettering; it shrinks to fit the width it is given. */
  static class Word extends View { String[] line; final float size, max; final boolean wake; int col = Color.WHITE;
    Word(Context c, String s, float size, float max, boolean stack, boolean wake) { super(c); this.max = max; this.wake = wake; line = stack ? s.split(" ") : new String[]{s}; float w = 1; for (String l : line) w = Math.max(w, Type.width(l)); this.size = Math.min(size, max*100/w); setContentDescription(s); if (android.os.Build.VERSION.SDK_INT >= 28) setAccessibilityHeading(true); }
    @Override protected void onMeasure(int a, int b) { float w = 0; for (String l : line) w = Math.max(w, Type.width(l)); setMeasuredDimension((int)Math.ceil(w*size/100), (int)Math.ceil(size*(1.17f*line.length-.17f))); }
    @Override protected void onDraw(Canvas c) { if (wake) { ink.setStyle(Paint.Style.FILL); ink.setColor(col); c.drawRect(-size*4.2f, size*.74f, size*.01f, size, ink); ink.setStyle(Paint.Style.STROKE); } for (int i = 0; i < line.length; i++) Type.draw(c, line[i], 0, i*size*1.17f, size, 0, col, false); } }

  /** The round mark: a sun cut by the lines of a wake. */
  /** Takes no room of its own, so it grows only as far as its neighbours do. */
  static class Thin extends View { Thin(Context c) { super(c); } @Override protected void onMeasure(int a, int b) { setMeasuredDimension(MeasureSpec.getMode(a) == MeasureSpec.EXACTLY ? MeasureSpec.getSize(a) : 0, MeasureSpec.getMode(b) == MeasureSpec.EXACTLY ? MeasureSpec.getSize(b) : 0); } }
  static class Mark extends Thin { static final Path m = new Path(); static { Path r = new Path(); m.addCircle(50, 50, 50, Path.Direction.CW); r.addRect(0, 36, 100, 45, Path.Direction.CW); r.addRect(0, 59, 100, 68, Path.Direction.CW); r.addRect(0, 82, 100, 91, Path.Direction.CW); r.addRect(76, 45, 85, 59, Path.Direction.CW); r.addRect(44, 68, 53, 82, Path.Direction.CW); m.op(r, Path.Op.DIFFERENCE); } final Paint q = new Paint(Paint.ANTI_ALIAS_FLAG);
    Mark(Context c) { super(c); setBackgroundColor(Color.WHITE); setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO); }
    @Override protected void onDraw(Canvas c) { float k = Math.min(getWidth(), getHeight())*.68f/100; c.translate(getWidth()/2f-50*k, getHeight()/2f-50*k); c.scale(k, k); q.setColor(0xff240a02); c.drawPath(m, q); } }
}
