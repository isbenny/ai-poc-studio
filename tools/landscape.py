"""Original synthetic footage for the editing lab. Requires Pillow and FFmpeg only to regenerate."""
from PIL import Image, ImageDraw
from math import sin,cos,pi,exp
from subprocess import Popen,PIPE
from random import Random
W,H=960,540
p=Popen(['ffmpeg','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','960x540','-r','24','-i','-','-f','lavfi','-i','sine=frequency=220:duration=12','-af','volume=0.035,afade=t=in:d=1,afade=t=out:st=11:d=1','-c:a','aac','-c:v','libx264','-crf','21','-pix_fmt','yuv420p','-movflags','+faststart','dawn.mp4'],stdin=PIPE)
for frame in range(288):
    t=frame/24
    r=Random(18)
    im=Image.new('RGB',(W,H))
    d=ImageDraw.Draw(im)
    def mix(a,b,f):
        return tuple(round(x*(1-f)+y*f) for x,y in zip(a,b))
    for y in range(315):
        d.line((0,y,W,y),mix((53,68,106),(255,177,117),min(1,(y/260)**.72)))
    sy=225-7*t
    d.ellipse((456,sy-64,584,sy+64),fill=(255,234,170))
    for j,col in enumerate(['#de8766','#ad615c','#74495a','#473550','#232b42']):
        pts=[]
        for x in range(-4,W+5,3):
            u=x+t*(j+1)**1.6
            y=205+27*j+28*sin(u/80+j)+13*sin(u/35+j*3)+6*cos(u/12)+2*sin(u*.5)+exp(-((x-510)/150)**2)*50
            pts.append((x,y))
        d.polygon(pts+[(W,H),(0,H)],fill=col)
    for y in range(347,H):
        d.line((0,y,W,y),mix((241,152,103),(34,41,71),(y-347)/193))
        x=520+sin(t*4+y*15)*r.random()*46
        w=r.random()*(y-300)*.4
        if y%3:d.line((x-w,y,x+w,y),fill=mix((255,228,152),(64,56,78),(y-347)/193))
    for k in range(9):
        x=168+31*t+k*26;y=97+14*sin(k*4)+4*k-2*t
        h=5*sin(t*6+k)
        d.line([(x-7,y-h),(x-4,y-h-1),(x,y),(x+4,y-h-1),(x+7,y-h)],fill='#302736',width=2)
    for side in [0,1]:
        for k in range(65):
            x=side*W+(1-2*side)*(k*6-t*3)
            y=270+(.65*k*6)+24*sin(k/8);h=r.randint(53,160)
            d.polygon([(x,y-h),(x-18,y),(x+18,y)],fill='#151d30')
            d.rectangle((x-11,y,x+11,H+100),fill='#151d30')
    p.stdin.write(im.tobytes())
p.stdin.close()
raise SystemExit(p.wait())
