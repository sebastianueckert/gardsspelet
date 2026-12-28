import numpy as np
from PIL import Image,ImageDraw
H=lambda s:np.array([int(s[i:i+2],16) for i in(1,3,5)],np.float32)
ramp=lambda *c:np.array([H(x) for x in c])
BAY=np.array([[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]])/16-.47
WOOL=ramp('#8c7f8e','#b7aaa8','#dccfbd','#f3ead6','#fffaf0');CREAM=ramp('#9a8480','#c9b19c','#ead6bd','#f8ecd8','#fffaf0');FACE=ramp('#7d5a56','#a97c6e','#d2a68e','#ecc9b0','#f9e2cd')
WHITE=ramp('#756a80','#a89fa8','#d6cdc6','#f1eade','#fffcf4');BLK=ramp('#16121d','#241e2b','#39313d','#524858','#6d6272');BRN=ramp('#3c1f24','#5e3029','#874a34','#ab6a45','#c98c60')
DARKF=ramp('#1c171f','#2c252c','#443a3f','#5f5352','#7a6c67');PINK=ramp('#7d4650','#b06a6c','#d99590','#f0b9ac','#fbd8cb');SKIN=ramp('#8a4f46','#b97460','#dfa07f','#f3c4a0','#fbdcbf')
GRN=ramp('#17363a','#22513f','#357345','#5a994d','#8fbd5a');GRN2=ramp('#1d3f38','#2f633f','#4c8a45','#7bae4e','#b4d061');PINE=ramp('#12303a','#1b4644','#28614c','#3d7f55','#62a062');WOOD=ramp('#2d1c24','#4a2f2c','#6d4836','#8f6545','#b08a5e')
RED=ramp('#5a1a2a','#8c2a30','#bd4238','#dc6a4a','#f0986a');BLU=ramp('#1f2a4a','#2f456e','#44689a','#6792bf','#97bcd8');TEAL=ramp('#1c3a44','#2a5a60','#3f7d7e','#66a39a','#98c6b4');TAN=ramp('#6b4a44','#96705a','#c39c74','#e2c597','#f5e3bd')
GOLD=ramp('#7a4a22','#ad7428','#dba23a','#f3c95c','#ffe99a');OR=ramp('#6b2f22','#9c4c2a','#cf7a3a','#eca35a','#ffcb8a');HAIRA=ramp('#22141c','#38211f','#553327','#754a34','#94664a');HAIRB=ramp('#54301f','#80502b','#ad7538','#d09a52','#ecc27c')
class Sp:
    def __init__(s,w,h,k=1):
        s.k=k;s.w,s.h=int(round(w*k)),int(round(h*k));s.z=np.full((s.h,s.w),-1e9);s.c=np.zeros((s.h,s.w,3),np.float32);s.d=np.zeros((s.h,s.w,3),np.float32);s.id=np.zeros((s.h,s.w),int);s.n=0;s.post=[]
        s.Y,s.X=np.mgrid[0:s.h,0:s.w]+.5
    def e(s,x,y,z,a,b,c,R,rot=0,tex=None,lift=0,wool=0,g=None,seed=0):
        k=s.k;x,y,z,a,b,c=[v*k for v in(x,y,z,a,b,c)];dx,dy=s.X-x,s.Y-y;t=np.deg2rad(rot);u=dx*np.cos(t)+dy*np.sin(t);v=-dx*np.sin(t)+dy*np.cos(t);q=1-(u/a)**2-(v/b)**2;m=q>0
        if not m.any():return s
        n=np.sqrt(np.maximum(q,0));zz=z+c*n;nx,ny=u/a**2,v/b**2;nz=n/c;l=np.sqrt(nx**2+ny**2+nz**2)+1e-9;nx,ny,nz=nx/l,ny/l,nz/l;gx=nx*np.cos(t)-ny*np.sin(t);gy=nx*np.sin(t)+ny*np.cos(t)
        L=(-gx*.42-gy*.68+nz*.6)*.5+.5+lift
        if wool:L=L+wool*np.sin(u*2.1/wool*.12+np.cos(v*.9)*2+seed)*np.cos(v*1.1+u*.35+seed*2)
        m&=zz>s.z
        if s.h>4:L=L+BAY[s.Y.astype(int)%4,s.X.astype(int)%4]*.055
        i=np.clip((L*len(R)*1.02-.12).astype(int),0,len(R)-1);col=R[i]
        if tex is not None:
            for R2,f in tex:
                mm=f(s.X/k,s.Y/k);col=np.where(mm[...,None],R2[np.minimum(i,len(R2)-1)],col)
        s.n+=1;gid=g or s.n;s.c[m]=col[m];s.d[m]=R[0];s.z[m]=zz[m];s.id[m]=gid;return s
    def cap(s,p,R,g=None,**o):
        s.n+=1;g=g or 1000+s.n
        for (x0,y0,z0,r0),(x1,y1,z1,r1) in zip(p,p[1:]):
            n=max(2,int(np.hypot(x1-x0,y1-y0)*s.k/max(.6,min(r0,r1)*s.k*.35)))
            for j in range(n+1):
                t=j/n;r=r0+(r1-r0)*t;s.e(x0+(x1-x0)*t,y0+(y1-y0)*t,z0+(z1-z0)*t,r,r,r,R,g=g,**o)
        return s
    def px(s,x,y,c,w=1,h=1,sc=True):s.post.append((x,y,c,w,h,sc));return s
    def out(s,flip=False,inner=2.2,line=True):
        a=s.id>0;z=s.z;c=s.c.copy()
        if line:
            for ax,sh in((0,1),(0,-1),(1,1),(1,-1)):
                zz=np.roll(z,sh,ax);ii=np.roll(s.id,sh,ax);e=a&(ii!=s.id)&(ii>0)&(zz-z>inner*max(1,s.k*.5));c[e]=c[e]*.45+s.d[e]*.5
        o=np.zeros((s.h+2,s.w+2,4),np.uint8);o[1:-1,1:-1,:3]=np.clip(c,0,255);o[1:-1,1:-1,3]=a*255
        for x,y,q,w,h,sc in s.post:
            k=s.k if sc else 1;X,Y=int(round(x*s.k))+1,int(round(y*s.k))+1;W,Hh=max(1,int(round(w*k))),max(1,int(round(h*k)));o[Y:Y+Hh,X:X+W,:3]=H(q);o[Y:Y+Hh,X:X+W,3]=255
        if line:
            al=o[...,3]>0;O=o.copy()
            for ax,sh in((0,1),(0,-1),(1,1),(1,-1)):
                ra=np.roll(al,sh,ax);rc=np.roll(o[...,:3],sh,ax);e=ra&~al&(O[...,3]==0);O[e,:3]=(rc[e]*.22+np.array([30,20,34])*.7).astype(np.uint8);O[e,3]=255
            o=O
        im=Image.fromarray(o);return im.transpose(0) if flip else im
def noise(s,f):
    r=np.random.default_rng(s);p=r.uniform(0,6.28,6);return lambda x,y:np.sin(x*f+p[0]+1.4*np.sin(y*f*.8+p[1]))+np.sin(y*f*1.25+p[2]+1.2*np.sin(x*f*.7+p[3]))
def cow(R=WHITE,P=BLK,graze=0,seed=1,k=1):
    s=Sp(56,40,k);f=noise(seed,.27);T=[(P,lambda x,y:f(x,y)>.55)]
    for x,q in((12,-3),(33,2)):s.cap([(x+2,22,-6,3.2),(x+2+q*.3,29,-6,1.9),(x+2+q*.5,37,-6,1.6)],np.array(R)*.72,g=50+x);s.px(x+1+q*.5,37,'#2b2024',3,2)
    s.cap([(3.5,12,-2,1),(2.2,20,-2,.8),(2.2,27,-2,.8)],P);s.e(2.2,29,-2,1.4,2.6,1.4,P)
    s.e(21,17,0,18,9.6,9,R,tex=T,g=1).e(9.5,16,0,7.5,9.4,8,R,tex=T,g=1).e(33,17,0,8,9.6,8,R,tex=T,g=1);s.e(17,26,2,4,2.8,3,PINK)
    for x,q in((8,-2),(34,1)):s.cap([(x,22,5,3.8),(x+q*.3,29,5,2.1),(x+q*.4,37,5,1.7)],R,g=60+x);s.px(x-2+q*.4,37,'#352829',4,2)
    hx,hy=(47,30) if graze else(47,11)
    s.cap([(36,14,1,7),(42,22 if graze else 11,2,4.8),(hx-2,hy,3,4)],P,g=70);s.e(hx,hy,5,4.6,4.2,4.2,P,g=71).e(hx+3.6,hy+(3 if graze else 2.6),6,3.6,3,3.4,PINK,g=72,rot=25)
    s.e(hx-4.5,hy-2.5,8,3,1.5,1,P,rot=-20).cap([(hx-1,hy-4,3,1),(hx+.6,hy-6.6,3,.6)],TAN);s.e(hx+1.5,hy-2.5,7.5,1,2.6,1.4,R)
    s.px(hx,hy-1,'#f4ead8',1,1).px(hx+1,hy-1,'#120d14',1,1).px(hx+5,hy+2,'#6a3540',1,1);return s
def sheep(graze=0,seed=0,k=1,W=WOOL,F=DARKF):
    s=Sp(38,29,k);r=np.random.default_rng(seed)
    for x,z in((10,-4),(24,-4)):s.cap([(x+2,17,z,1.6),(x+2,26.5,z,1.2)],np.array(F)*.7)
    for x in(8.5,23):s.cap([(x,17,3,1.8),(x,27,3,1.3)],F)
    hx,hy=(31,20) if graze else(31,9)
    s.e(16,13,0,12,8,7,W,g=1,wool=.1)
    for i in range(24):
        a=i*2.4;q=np.sqrt((i+.5)/24);s.e(16+np.cos(a)*q*10.5,12.4+np.sin(a)*q*6.6,5.5*(1-q*q)+1,3.1,3,3,W,g=100+i,wool=.05*(k>1.5),seed=i)
    s.cap([(26,11,2,4.4),(28.5,(11+hy)/2+1,3,3.6)],W);s.e(hx,hy,5,3.6,3.1,3,F,rot=30,g=200).e(hx+2.6,hy+1.8,5.5,2.4,2,2.2,F,g=200);s.e(hx-3,hy-.8,8,2.6,1.2,1,F,rot=25);s.e(hx-1.4,hy-3,6,2.8,1.8,2.4,W)
    
    if k>2:s.e(hx+1,hy-.6,8.6,.95,.8,.3,ramp('#b98a4a','#d9ac62','#e8c27c'),g=300).e(hx+1.05,hy-.6,9,.6,.42,.3,BLK,lift=-.5,g=301);s.px(hx+.85,hy-.95,'#ffffff',.3,.3).px(hx+4.3,hy+1.6,'#120d12',.4,.25).px(hx+2.6,hy+3.1,'#120d12',1.6,.14)
    else:s.px(hx+.6,hy-1,'#f0d59a',1,1).px(hx+1,hy-1,'#0d0a10',1,1)
    return s
def lamb(k=1):
    s=Sp(27,27,k);b=k>2;F=FACE;W=CREAM
    for x,q in((8,-.6),(16.5,.6)):s.cap([(x+1.2,15,-3,1.8),(x+1+q,20,-3,1.05),(x+1.5+q,24.6,-3,.95)],np.array(W)*.8);s.e(x+1.8+q,25.6,-3,1.3,.9,1,BLK)
    s.cap([(4.4,11.5,-1,1.5),(2.7,14,-1,1.5),(2.3,17.5,-1,1.1)],W,wool=.06*b);s.e(11,13,0,7.6,4.9,4.4,W,g=1)
    n=30
    for i in range(n):
        a=i*2.4;q=np.sqrt((i+.5)/n);s.e(11+np.cos(a)*q*7,12.8+np.sin(a)*q*4.3,3.5*(1-q*q)+.8,1.9,1.85,1.9,W,g=(100+i) if b else 1,wool=.05*b,seed=i)
    for x,q in((6.4,.5),(15.2,-.3)):s.cap([(x,15,3,2.1),(x+q,20,3,1.2),(x+q*.6,24.6,3,1.05)],W,g=300+int(x),wool=.05*b);s.e(x+q*.6+.4,25.7,3,1.5,1,1.2,BLK)
    s.cap([(16,11.6,2,3.2),(18,8.6,3,2.5)],W,wool=.05*b);s.e(18.2,7.6,3,.9,.9,.9,W)
    s.e(17.4,4.9,1,1.3,3.2,.9,np.array(F)*.85,rot=78)
    s.e(20,5.8,5,3.5,3.15,3,F,g=200).e(22.9,7.4,5.6,2.5,1.95,2.2,F,g=200,rot=18)
    s.e(15.4,6.3,8.2,3.5,1.35,.9,F,rot=-14,g=210)
    if b:s.e(15.2,6.45,8.9,2.3,.7,.5,PINK,rot=-14,g=210)
    for i in range(8):
        a=i*2.4;s.e(19+np.cos(a)*1.4,2.9+np.sin(a)*.75,6.4,1.15,1.05,1.1,W,g=(220+i) if b else 220,wool=.05*b)
    if b:
        s.e(21.05,5.35,8.2,.78,.95,.35,BLK,lift=-.5,g=230);s.px(20.75,4.75,'#ffffff',.36,.36).px(21.3,5.75,'#a88a86',.2,.2);s.e(24.75,7.0,7.6,.62,.5,.5,PINK,g=231,lift=-.1)
        s.px(24.7,7.05,'#6d3540',.22,.22);s.px(23.6,8.65,'#8c5a52',.9,.13).px(23.35,8.5,'#8c5a52',.3,.13);s.e(21.6,7.3,7.9,.9,.5,.2,PINK,lift=.12,g=200)
    else:s.px(21,5,'#1a1016',1,2,0).px(25,7,'#c4766e',1,1,0)
    return s
def hen(R=OR,k=1):
    s=Sp(16,16,k);s.e(3,6,0,3.4,2.2,1.5,BLK if R is OR else R,rot=48).e(7.6,9,0,4.8,3.8,3.6,R).e(6.6,9,3.4,2.8,2,1,np.array(R)*.88).cap([(10.4,7.6,1,2.3),(11.6,4.4,1,1.7)],R)
    s.px(11,1,'#d8453a',2,1).px(10,2,'#d8453a',2,1).px(13,4,'#f0b040',2,1).px(12,4,'#160d12',1,1).px(13,5,'#d8453a',1,2)
    for x in(7,9):s.px(x,13,'#d9912f',1,2).px(x+1,14,'#d9912f',1,1)
    return s
def cat():
    s=Sp(18,11);s.e(7,6.5,0,5.6,3.6,3,OR,tex=[(BRN,lambda x,y:(np.sin(x*2.1+y*.4)>.72)&(y<7))]).e(12.5,5.2,3,3,2.6,2.6,OR);s.cap([(3,8.4,3,1.2),(8,9,4,1.2),(11,9,4,1)],OR);s.px(10,1,'#cf7a3a',1,2).px(14,1,'#cf7a3a',1,2).px(12,5,'#3c1f24',1,1).px(14,5,'#3c1f24',1,1).px(13,6,'#e59a90',1,1);return s
def dog(k=1):
    s=Sp(30,24,k);
    for x in(9,20):s.cap([(x+1,13,-3,1.8),(x+1,21,-3,1.1)],np.array(WHITE)*.75)
    s.cap([(6,10,0,1.4),(3,7,0,1.6),(1.6,3.6,0,.9)],BLK);s.e(14,11,0,8.6,4.2,4,BLK).e(20.5,11.6,1,3.4,4.2,3.6,WHITE)
    for x in(7.6,20):s.cap([(x,13,3,2),(x,21.4,3,1.2)],WHITE)
    s.e(23.4,6.4,3,3.4,3.1,3,BLK,g=5).e(26.4,7.6,3.6,2.4,1.5,1.8,WHITE);s.e(21,4.4,6,1.4,2.2,.8,BLK,rot=30).px(24,5,'#f3e6cc',1,1).px(25,5,'#120d14',1,1).px(28,7,'#120d14',1,1).px(25,9,'#e07a80',2,1);return s
def girl(t,k=1):
    s=Sp(26,44,k);A=t=='A';pt,tp,bt,hr=(BLU,RED,BRN,HAIRA) if A else(BRN,TAN,RED,HAIRB)
    if A:s.e(13,20,-4,6.4,6.2,3,BRN)
    s.cap([(10.6,26,-1,2.6),(10,33,-1,2.1),(9.8,38,-1,1.8)],pt).cap([(15.2,26,1,2.6),(16,33,2,2.1),(16.4,39,2,1.8)],pt);s.cap([(9.8,38,0,2),(9.6,41,1,2.1)],bt).cap([(16.4,38.6,3,2.1),(16.8,41.8,4,2.2)],bt)
    s.e(13,20.5,1,5,7.2,3.6,tp)
    if A:s.e(9.6,20,3,2,6,2.4,GRN2,lift=-.15).e(16.4,20,3,2,6,2.4,GRN2,lift=-.15)
    else:s.cap([(13,19,3,2.6),(13,23,3,3.7),(13,28,3,4.2)],TEAL).cap([(11,16,4,.6),(11,19,4,.6)],TEAL).cap([(15.2,16,4,.6),(15.2,19,4,.6)],TEAL)
    s.cap([(8.4,16.4,0,2),(6.4,21.4,0,1.7),(6.2,25,1,1.4)],tp).cap([(17.6,16.4,2,2),(19.8,21.4,3,1.7),(20.6,24.6,4,1.4)],tp);s.e(6.2,27,1.4,1.4,1.5,1.4,SKIN).e(21,26.6,4,1.4,1.5,1.4,SKIN)
    s.cap([(13,14,1,1.6),(13,12,1,1.6)],SKIN);s.e(13,7.4,-1,5.2,5.6,4,hr);s.e(13,8.4,3,4.2,4.6,3,SKIN)
    s.e(11.2,4.4,5,3.4,2.2,2,hr,rot=-22).e(15.6,4.4,5,2.7,2.1,2,hr,rot=28)
    if A:s.cap([(17.4,9,1,1.6),(18.6,13,3,1.6),(18.2,17,4,1.5),(17.8,20,4,.9)],hr)
    else:s.cap([(17,4,-2,1.8),(20.4,6,-2,2),(20.6,11,-2,1.6),(19.6,14,-2,.8)],hr);s.cap([(20.8,27,4,.6),(20.8,29,4,.6)],WOOD).e(20.8,32,4,3,3.4,2.6,ramp('#4a5868','#74879a','#a3b4bf','#cfdadb','#f0f5f0'))
    s.px(11,8,'#2a1820',1,2).px(15,8,'#2a1820',1,2).px(12,11,'#b05a52',2,1).px(10,10,'#ea9e86',1,1).px(16,10,'#ea9e86',1,1);return s
def tree(h,R=GRN,apples=0,seed=0):
    r=np.random.default_rng(seed);w=int(h*.95)+4;s=Sp(w,h+4);cx=w/2;q=h/60
    s.cap([(cx,h+1,0,3.2*q),(cx+.5*q,h*.72,0,2.2*q),(cx-1*q,h*.5,0,1.8*q)],WOOD).cap([(cx,h*.7,1,1.6*q),(cx+9*q,h*.52,1,1*q)],WOOD).cap([(cx,h*.74,1,1.6*q),(cx-9*q,h*.55,1,1*q)],WOOD)
    P=[]
    for i in range(46):
        a=i*2.4;u=np.sqrt((i+.5)/46);x=cx+np.cos(a)*u*h*.36*(1+.1*np.sin(a*3+seed));y=h*.36+np.sin(a)*u*h*.3;z=h*.2*(1-u*u)+r.uniform(-2,2);P.append((x,y,z));rr=h*r.uniform(.065,.105);li=.2*(-(y-h*.36)/(h*.3)-(x-cx)/(h*.5))*.55-.06
        s.e(x,y,z,rr*1.15,rr,rr,R,lift=li,g=1000+i)
    im=np.array(s.out(inner=3));al=im[...,3]>0;H2,W2=al.shape
    for _ in range(int(h*h*.05)):
        x,y=r.integers(1,W2-2),r.integers(1,int(h*.72));
        if al[y,x] and al[y,x+1]:c=R[4] if r.random()<.5-.35*(y/h) else R[1];im[y,x:x+2,:3]=im[y,x:x+2,:3]*.45+c*.55
    for _ in range(int(h*1.5)):
        a=r.uniform(0,6.28);y=int(h*.36+np.sin(a)*h*.36);x=int(cx+np.cos(a)*h*.42)
        if 1<y<H2-2 and 1<x<W2-2 and not al[y,x] and al[max(0,y-1):y+2,x-1:x+2].any():im[y,x]=(*R[1 if y>h*.4 else 3].astype(int),255)
    if apples:
        for _ in range(apples):
            i=r.integers(46);x,y=int(P[i][0]+r.uniform(-3,3)),int(P[i][1]+r.uniform(-2,3))
            if al[min(H2-3,y+1),min(W2-3,x+1)]:im[y:y+3,x:x+3]=(90,24,36,255);im[y:y+2,x:x+2]=(206,62,48,255);im[y,x]=(248,150,110,255)
    return Image.fromarray(im)
def pine(h,R=PINE,seed=0):
    r=np.random.default_rng(seed);w=int(h*.6)+4;s=Sp(w,h+4);cx=w/2;s.cap([(cx,h+1,0,2),(cx,h*.7,0,1.6)],WOOD)
    for i in range(7):
        y=h*(.9-i*.125);W=h*(.27-i*.034)
        for j in range(9):u=(j-4)/4;s.e(cx+u*W,y+abs(u)*h*.035-u*u*0,8*(1-abs(u))+i*2.2,h*.05,h*.065,3,R,g=100+i*10+j,lift=-.1*u+.02*i-.08*(j%2))
    s.e(cx,h*.06,16,1.2,3.4,1,R);return s.out(inner=2)
