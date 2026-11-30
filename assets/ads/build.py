import subprocess, os
from PIL import Image, ImageDraw, ImageFont
V='/home/user/hamerkaz-site/assets/video/'
F900='/tmp/claude-0/ads/heebo-900-merged.ttf'
F800='/tmp/claude-0/ads/heebo-800-merged.ttf'
NAVY=(10,42,98); TURQ=(44,195,181); INK=(6,47,44)
def font(p,s): return ImageFont.truetype(p,s,layout_engine=ImageFont.Layout.RAQM)
def overlay(text, path, fg=(255,255,255), bg=NAVY, size=78, y=230):
    im=Image.new('RGBA',(1080,1920),(0,0,0,0)); d=ImageDraw.Draw(im)
    MAXW=900
    def wrap(t,f):
        out=[]
        for para in t.split('\n'):
            cur=''
            for w in para.split(' '):
                nxt=(cur+' '+w).strip()
                if cur and d.textlength(nxt,font=f,direction='rtl')>MAXW: out.append(cur); cur=w
                else: cur=nxt
            out.append(cur)
        return out
    f=font(F900,size); lines=wrap(text,f)
    lh=int(size*1.22)
    widths=[d.textlength(l,font=f,direction='rtl') for l in lines]
    W=int(max(widths))+90; H=lh*len(lines)+60; x0=(1080-W)//2
    d.rounded_rectangle((x0,y,x0+W,y+H),radius=34,fill=bg+(235,))
    for i,l in enumerate(lines):
        w=widths[i]; d.text(((1080-w)/2, y+28+i*lh), l, font=f, fill=fg, direction='rtl')
    im.save(path)
def endcard(path):
    im=Image.new('RGB',(1080,1920),(8,24,47)); d=ImageDraw.Draw(im)
    logo=Image.open('/home/user/hamerkaz-site/assets/brand/logo-transparent.png').convert('RGBA')
    card=Image.new('RGBA',(620,640),(255,255,255,255)); lw=520; l2=logo.resize((lw,int(logo.height*lw/logo.width)))
    card.paste(l2,((620-lw)//2,(640-l2.height)//2),l2)
    mask=Image.new('L',card.size,0); ImageDraw.Draw(mask).rounded_rectangle((0,0,620,640),48,fill=255)
    im.paste(card,(230,330),mask)
    def ctext(t,y,size,fill,fp=F900):
        f=font(fp,size); w=d.textlength(t,font=f,direction='rtl'); d.text(((1080-w)/2,y),t,font=f,fill=fill,direction='rtl')
    ctext('ניקוי תעלות מיזוג מבפנים',1040,74,(255,255,255))
    ctext('תיעוד לפני ואחרי · אחריות לשנה',1150,52,(167,216,240),F800)
    f=font(F900,70); t='שלחו לנו הודעה בוואטסאפ'; w=d.textlength(t,font=f,direction='rtl')
    d.rounded_rectangle(((1080-w)/2-60,1330,(1080+w)/2+60,1480),radius=75,fill=TURQ)
    d.text(((1080-w)/2,1355),t,font=f,fill=INK,direction='rtl')
    im.save(path)
def run(cmd): r=subprocess.run(cmd,capture_output=True,text=True); 
def seg(src,ss,t,ov,out):
    vf="scale=1080:1920,setsar=1,fps=30[v0];[v0][1:v]overlay=0:0"
    af=f"afade=t=in:d=0.12,afade=t=out:st={t-0.15:.2f}:d=0.15,aresample=44100"
    r=subprocess.run(['ffmpeg','-v','error','-y','-ss',str(ss),'-t',str(t),'-i',V+src,'-i',ov,'-filter_complex',vf,'-af',af,'-ac','2','-c:v','libx264','-crf','20','-preset','medium','-pix_fmt','yuv420p','-c:a','aac','-b:a','128k',out],capture_output=True,text=True)
    assert r.returncode==0, r.stderr
def endseg(out, dur=2.6):
    r=subprocess.run(['ffmpeg','-v','error','-y','-loop','1','-t',str(dur),'-i','end.png','-f','lavfi','-t',str(dur),'-i','anullsrc=r=44100:cl=stereo','-vf','fps=30,format=yuv420p,fade=t=in:d=0.25','-c:v','libx264','-crf','20','-c:a','aac','-shortest',out],capture_output=True,text=True)
    assert r.returncode==0, r.stderr
endcard('end.png'); endseg('end.mp4')
ADS={
 'ad1-dust-bag':[('job3.mp4',15.5,4.3,'זה מה שיצא מהתעלות\nשל דירה אחת'),('job1.mp4',15.3,2.3,'מברשת שנכנסת לעומק התעלה'),('job2.mp4',17.6,1.6,'ושאיבה בעוצמה של 3,600W')],
 'ad2-filter':[('job3.mp4',0.0,1.25,'שוטפים פילטרים?'),('job3.mp4',2.0,3.6,'זה לא מנקה את התעלות'),('job1.mp4',15.3,2.3,'האבק נשאר בתוך התעלה'),('job3.mp4',17.8,2.0,'ככה זה נראה מבפנים')],
 'ad3-process':[('job1.mp4',11.8,1.8,'פותחים את התריס'),('job1.mp4',15.3,2.3,'מברישים ושואבים את התעלה'),('job1.mp4',19.0,2.2,'מחטאים ומרכיבים'),('job3.mp4',17.8,2.0,'וזה מה שהוצאנו')],
}
for name,segs in ADS.items():
    parts=[]
    for i,(src,ss,t,txt) in enumerate(segs):
        ov=f'{name}-o{i}.png'; overlay(txt,ov); out=f'{name}-s{i}.mp4'; seg(src,ss,t,ov,out); parts.append(out)
    parts.append('end.mp4')
    open(f'{name}.txt','w').write(''.join(f"file '{p}'\n" for p in parts))
    r=subprocess.run(['ffmpeg','-v','error','-y','-f','concat','-safe','0','-i',f'{name}.txt','-c:v','libx264','-crf','21','-preset','medium','-pix_fmt','yuv420p','-c:a','aac','-b:a','128k','-movflags','+faststart',f'{name}.mp4'],capture_output=True,text=True)
    assert r.returncode==0, r.stderr
    print(name,'ok')
