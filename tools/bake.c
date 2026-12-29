/* Light bake: irradiance on a 3D grid, six directions per probe, by repeated one-bounce path tracing.
   npx esbuild tools/export.ts --bundle --platform=node --outfile=/tmp/export.cjs && node /tmp/export.cjs
   gcc -O3 -march=native -ffast-math -fopenmp tools/bake.c -o /tmp/bake -lm && /tmp/bake /tmp/bake.bin /tmp/vol.bin 220 && python3 tools/pack_light.py */
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <omp.h>
typedef float F; typedef struct { F x,y,z; } V; static inline V v(F a,F b,F c){V r={a,b,c};return r;}
static inline V sub(V a,V b){return v(a.x-b.x,a.y-b.y,a.z-b.z);} static inline V mad(V a,V b,F k){return v(a.x+b.x*k,a.y+b.y*k,a.z+b.z*k);} static inline F dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;} static inline V cross(V a,V b){return v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);}
typedef struct {V a,e1,e2,n;} T; typedef struct {F lo[3],hi[3]; int l,n;} N; static T*t; static V*alb; static N*bv; static int nb=1,nt; static int*ix; static V*cen;
static void build(int k,int s,int n){N*b=bv+k;for(int a=0;a<3;a++){b->lo[a]=1e9;b->hi[a]=-1e9;}F cl[3]={1e9,1e9,1e9},ch[3]={-1e9,-1e9,-1e9};
 for(int i=s;i<s+n;i++){T*q=t+ix[i];V p[3]={q->a,mad(q->a,q->e1,1),mad(q->a,q->e2,1)};for(int j=0;j<3;j++){F*c=&p[j].x;for(int a=0;a<3;a++){if(c[a]<b->lo[a])b->lo[a]=c[a];if(c[a]>b->hi[a])b->hi[a]=c[a];}}F*c=&cen[ix[i]].x;for(int a=0;a<3;a++){if(c[a]<cl[a])cl[a]=c[a];if(c[a]>ch[a])ch[a]=c[a];}}
 if(n<=4){b->l=s;b->n=n;return;}
 int ax=0;F best=1e30;int bs=-1;F mid=0;for(int a=0;a<3;a++){F w=ch[a]-cl[a];if(w<1e-6)continue;enum{B=12};F lo[B][3],hi[B][3];int c[B]={0};for(int i=0;i<B;i++)for(int j=0;j<3;j++){lo[i][j]=1e9;hi[i][j]=-1e9;}
  for(int i=s;i<s+n;i++){int q=(int)(((&cen[ix[i]].x)[a]-cl[a])/w*(B-0.001f));c[q]++;T*r=t+ix[i];V p[3]={r->a,mad(r->a,r->e1,1),mad(r->a,r->e2,1)};for(int j=0;j<3;j++)for(int d=0;d<3;d++){F z=(&p[j].x)[d];if(z<lo[q][d])lo[q][d]=z;if(z>hi[q][d])hi[q][d]=z;}}
  for(int m=1;m<B;m++){F s2=0;for(int side=0;side<2;side++){F L[3]={1e9,1e9,1e9},H[3]={-1e9,-1e9,-1e9};int cc=0;for(int i=side?m:0;i<(side?B:m);i++){cc+=c[i];for(int d=0;d<3;d++){if(lo[i][d]<L[d])L[d]=lo[i][d];if(hi[i][d]>H[d])H[d]=hi[i][d];}}if(!cc){s2=1e30;break;}F X=H[0]-L[0],Y=H[1]-L[1],Z=H[2]-L[2];s2+=(X*Y+Y*Z+Z*X)*cc;}if(s2<best){best=s2;ax=a;bs=m;mid=cl[a]+w*m/B;}}}
 int i=s;if(bs<0)i=s+n/2;else{int j=s+n-1;while(i<=j){if((&cen[ix[i]].x)[ax]<mid)i++;else{int q=ix[i];ix[i]=ix[j];ix[j]=q;j--;}}if(i==s||i==s+n)i=s+n/2;}
 int l=nb;nb+=2;b->l=l;b->n=0;build(l,s,i-s);build(l+1,i,n-(i-s));}
static int hit(V o,V d,F*tm,int any){V id=v(1/d.x,1/d.y,1/d.z);int st[64],sp=0,h=-1;st[sp++]=0;while(sp){N*b=bv+st[--sp];F a=(b->lo[0]-o.x)*id.x,c=(b->hi[0]-o.x)*id.x,n=fminf(a,c),f=fmaxf(a,c);a=(b->lo[1]-o.y)*id.y;c=(b->hi[1]-o.y)*id.y;n=fmaxf(n,fminf(a,c));f=fminf(f,fmaxf(a,c));a=(b->lo[2]-o.z)*id.z;c=(b->hi[2]-o.z)*id.z;n=fmaxf(n,fminf(a,c));f=fminf(f,fmaxf(a,c));if(f<fmaxf(n,0)||n>*tm)continue;
 if(b->n){for(int i=b->l;i<b->l+b->n;i++){T*q=t+i;V p=cross(d,q->e2);F e=dot(q->e1,p);if(fabsf(e)<1e-9f)continue;F ie=1/e;V s=sub(o,q->a);F u=dot(s,p)*ie;if(u<0||u>1)continue;V r=cross(s,q->e1);F w=dot(d,r)*ie;if(w<0||u+w>1)continue;F k=dot(q->e2,r)*ie;if(k>1e-4f&&k<*tm){*tm=k;h=i;if(any)return h;}}}
 else{F*x=&d.x;int m=0;F w=0;N*L=bv+b->l;for(int a2=0;a2<3;a2++){F g=L[1].lo[a2]+L[1].hi[a2]-L[0].lo[a2]-L[0].hi[a2];if(fabsf(g*x[a2])>fabsf(w)){w=g*x[a2];m=1;}}(void)m;if(w>0){st[sp++]=b->l+1;st[sp++]=b->l;}else{st[sp++]=b->l;st[sp++]=b->l+1;}}}return h;}
enum{NX=42,NY=42,NZ=86}; static const F X0=-12.3f,Y0=0.12f,Z0=-50.8f,DX=0.6f; static F (*E)[6][3],(*E2)[6][3],(*LD)[6][3]; static unsigned char*ok;
static inline int id(int i,int j,int k){return (k*NY+j)*NX+i;}
static void look(V p,V n,F*o){F x=(p.x-X0)/DX,y=(p.y-Y0)/DX,z=(p.z-Z0)/DX;x=fminf(fmaxf(x,0),NX-1.001f);y=fminf(fmaxf(y,0),NY-1.001f);z=fminf(fmaxf(z,0),NZ-1.001f);int i=x,j=y,k=z;x-=i;y-=j;z-=k;int A=n.x>0?0:1,B=n.y>0?2:3,C=n.z>0?4:5;F a=n.x*n.x,b=n.y*n.y,c=n.z*n.z;o[0]=o[1]=o[2]=0;for(int q=0;q<8;q++){F w=(q&1?x:1-x)*(q&2?y:1-y)*(q&4?z:1-z);F(*e)[3]=E[id(i+(q&1),j+(q>>1&1),k+(q>>2&1))];for(int h=0;h<3;h++)o[h]+=w*(a*e[A][h]+b*e[B][h]+c*e[C][h]);}}
static const F SKY[3]={3.4f,3.4f,3.35f},SUNC[3]={8.6f,7.7f,6.3f},LAMP[3]={1.0f,.76f,.5f},WIN[3]={2.8f,2.65f,2.4f};
/* the coffee corner: its own lamps, and a window onto the street that is sampled directly */
static const F DAY[3]={3.3f,3.45f,3.6f},CLAMP[3]={1.f,.84f,.66f}; static F QA[3],QB[3]; static int street=0;
static inline void shine(int g,V d,F tm,V p,V sun,F*L,int soft){V n=t[g].n;if(dot(n,d)>0)n=v(-n.x,-n.y,-n.z);V x=mad(mad(p,d,tm),n,.06f);F e[3];look(mad(x,n,soft?.12f:.3f),n,e);F cs=dot(n,sun);if(cs>0){F q2=100;if(hit(x,sun,&q2,1)<0)for(int k=0;k<3;k++)e[k]+=SUNC[k]*cs;}F*A=&alb[g].x,w=soft&&tm<.3f?.35f+.65f*tm/.3f:1;for(int k=0;k<3;k++)L[k]=e[k]*A[k]*.3183f*w;}
int main(int c,char**a){FILE*f=fopen(a[1],"rb");F h[2];fread(h,4,2,f);nt=h[0];int nl=h[1];F*lm=malloc(nl*16);fread(lm,16,nl,f);int cv=0,ct=0,cl=0;F*CL=0,*CV=0,*CA=0;int*CT=0;if(c>5){FILE*g=fopen(a[4],"rb");int q[4];fread(q,4,4,g);cv=q[0];ct=q[1];cl=q[2];CL=malloc(cl*16);fread(CL,16,cl,g);CV=malloc(cv*44);fread(CV,44,cv,g);CT=malloc(ct*12);fread(CT,12,ct,g);CA=malloc(ct*16);fread(CA,16,ct,g);fclose(g);}
 F*tv=malloc((nt+ct)*36);fread(tv,36,nt,f);V*al=malloc((nt+ct)*12);fread(al,12,nt,f);fclose(f);
 for(int k=0;k<3;k++){QA[k]=1e9;QB[k]=-1e9;}for(int i=0;i<ct;i++){int m=CA[i*4+3];if(m>1)continue;for(int j=0;j<3;j++)memcpy(tv+(nt*9+j*3),CV+CT[i*3+j]*11,12);if(m==1){street=1;for(int j=0;j<3;j++)for(int k=0;k<3;k++){F z=tv[nt*9+j*3+k];if(z<QA[k])QA[k]=z;if(z>QB[k])QB[k]=z;}al[nt]=v(-1,0,0);}else al[nt]=*(V*)(CA+i*4);nt++;}
 t=malloc(nt*sizeof(T));cen=malloc(nt*12);ix=malloc(nt*4);bv=malloc(sizeof(N)*nt*2);for(int i=0;i<nt;i++){V p=*(V*)(tv+i*9),q=*(V*)(tv+i*9+3),r=*(V*)(tv+i*9+6);t[i].a=p;t[i].e1=sub(q,p);t[i].e2=sub(r,p);V n=cross(t[i].e1,t[i].e2);F l=sqrtf(dot(n,n))+1e-12f;t[i].n=v(n.x/l,n.y/l,n.z/l);cen[i]=v((p.x+q.x+r.x)/3,(p.y+q.y+r.y)/3,(p.z+q.z+r.z)/3);ix[i]=i;}
 build(0,0,nt);T*t2=malloc(nt*sizeof(T));alb=malloc(nt*12);for(int i=0;i<nt;i++){t2[i]=t[ix[i]];alb[i]=al[ix[i]];}t=t2;
 int M=NX*NY*NZ;E=calloc(M,72);E2=calloc(M,72);LD=calloc(M,72);ok=calloc(M,1);V sun=v(.30f,1,-.22f);{F l=sqrtf(dot(sun,sun));sun=v(sun.x/l,sun.y/l,sun.z/l);}
 int R=atoi(c>3?a[3]:"160");
 #pragma omp parallel for schedule(dynamic,64)
 for(int m=0;m<M;m++){V p=v(X0+DX*(m%NX),Y0+DX*(m/NX%NY),Z0+DX*(m/NX/NY));for(int l=0;l<nl;l++){V q=sub(*(V*)(lm+l*4),p);F d2=dot(q,q);F rad=lm[l*4+3]>5?14:7;if(d2>rad*rad)continue;F d=sqrtf(d2);V u=v(q.x/d,q.y/d,q.z/d);F tm=d-.35f;if(tm>0&&hit(p,u,&tm,1)>=0)continue;F fall=1-d/rad;F I=lm[l*4+3]/(d2+.45f)*fall*fall*1.25f;for(int k=0;k<6;k++){F w=(k&1?-1:1)*(&u.x)[k>>1];if(w>0)for(int h2=0;h2<3;h2++)LD[m][k][h2]+=I*w*LAMP[h2];}}for(int l=0;l<cl;l++){V q=sub(*(V*)(CL+l*4),p);F d2=dot(q,q);if(d2>49)continue;F d=sqrtf(d2);V u=v(q.x/d,q.y/d,q.z/d);F tm=d-.03f;if(tm>0&&hit(p,u,&tm,1)>=0)continue;F I=CL[l*4+3]*.38f/(d2+.12f);for(int k=0;k<6;k++){F w=(k&1?-1:1)*(&u.x)[k>>1];if(w>0)for(int h2=0;h2<3;h2++)LD[m][k][h2]+=I*w*CLAMP[h2];}}}
 fprintf(stderr,"lamps done\n");
 for(int it=0;it<4;it++){
 #pragma omp parallel for schedule(dynamic,64)
 for(int m=0;m<M;m++){V p=v(X0+DX*(m%NX),Y0+DX*(m/NX%NY),Z0+DX*(m/NX/NY));F s[6][3]={{0}};int back=0;unsigned seed=m*7919u+it*104729u+1;F r1=(rand_r(&seed)%1000)/1000.f,r2=(rand_r(&seed)%1000)/1000.f;int RR=it==3?R*4:R;
  for(int i=0;i<RR;i++){F u=(i+.5f)/RR,w=fmodf(i*.61803399f+r1,1.f);u=fmodf(u+r2,1.f);F z=1-2*u,q=sqrtf(fmaxf(0,1-z*z));V d=v(q*cosf(w*6.2831853f),z,q*sinf(w*6.2831853f));if(fabsf(d.x)<1e-5f)d.x=1e-5f;if(fabsf(d.y)<1e-5f)d.y=1e-5f;if(fabsf(d.z)<1e-5f)d.z=1e-5f;F tm=200;int g=hit(p,d,&tm,0);F L[3];
   if(g<0){if(d.y>.25f)for(int k=0;k<3;k++)L[k]=SKY[k];else if(d.z<0)for(int k=0;k<3;k++)L[k]=WIN[k];else L[0]=L[1]=L[2]=0;}
   else if(alb[g].x<0){for(int k=0;k<3;k++)L[k]=d.x>0?DAY[k]:0;}
   else{V n=t[g].n;if(dot(n,d)>0){n=v(-n.x,-n.y,-n.z);if(tm<1.2f)back++;}V x=mad(mad(p,d,tm),n,.06f);F e[3];look(mad(x,n,.3f),n,e);F cs=dot(n,sun);if(cs>0){F q2=100;if(hit(x,sun,&q2,1)<0)for(int k=0;k<3;k++)e[k]+=SUNC[k]*cs;}F*A=&alb[g].x;for(int k=0;k<3;k++)L[k]=e[k]*A[k]*.3183f;}
   for(int k=0;k<6;k++){F cw=(k&1?-1:1)*(&d.x)[k>>1];if(cw>0)for(int h2=0;h2<3;h2++)s[k][h2]+=L[h2]*cw;}}
  if(it==0)ok[m]=1;for(int k=0;k<6;k++)for(int h2=0;h2<3;h2++)E2[m][k][h2]=LD[m][k][h2]+s[k][h2]*12.566f/RR;}
  /* probes buried in walls are black: grow their neighbours into them */
  for(int m=0;m<M;m++){F q=0;for(int k=0;k<6;k++)q+=E2[m][k][1];F X=fabsf(X0+DX*(m%NX)),Y=Y0+DX*(m/NX%NY),Z=Z0+DX*(m/NX/NY);int out=X>12.f||Z>-.95f||Z<-50.4f||(X>7.f&&Y>20.5f)||(X>6.95f&&Z<-42.7f&&!(X>8.4f&&X<10.8f&&Z>-44.9f))||(Y>20.6f&&X>4.6f+2.4f*sqrtf(fmaxf(0,1-(Y-21.2f)*(Y-21.2f)/10.3f)));ok[m]=q>.02f&&!out;} /* the open air outside the walls does not count */
  for(int g=0;g<3;g++){unsigned char*o2=malloc(M);memcpy(o2,ok,M);for(int k=0;k<NZ;k++)for(int j=0;j<NY;j++)for(int i=0;i<NX;i++){int m=id(i,j,k);if(ok[m])continue;int n=0;F s[6][3]={{0}};for(int d=0;d<6;d++){int i2=i+(d==0)-(d==1),j2=j+(d==2)-(d==3),k2=k+(d==4)-(d==5);if(i2<0||j2<0||k2<0||i2>=NX||j2>=NY||k2>=NZ)continue;int q=id(i2,j2,k2);if(!ok[q])continue;n++;for(int e=0;e<6;e++)for(int h2=0;h2<3;h2++)s[e][h2]+=E2[q][e][h2];}if(n){o2[m]=1;for(int e=0;e<6;e++)for(int h2=0;h2<3;h2++)E2[m][e][h2]=s[e][h2]/n;}}memcpy(ok,o2,M);free(o2);}
  void*sw=E;E=E2;E2=sw;F q=0;for(int m=0;m<M;m++)q+=E[m][2][1];fprintf(stderr,"bounce %d mean up %f\n",it,q/M);}
 f=fopen(a[2],"wb");fwrite(E,72,M,f);fclose(f);if(!cv)return 0;
 /* one more gather for every corner of every object in the coffee corner */
 int NR=c>6?atoi(a[6]):224;F*O=calloc(cv,24);
 #pragma omp parallel for schedule(dynamic,256)
 for(int i=0;i<cv;i++){V p=*(V*)(CV+i*11),n=*(V*)(CV+i*11+3);V o=mad(p,n,.0016f);V up=fabsf(n.y)<.92f?v(0,1,0):v(1,0,0),tx=cross(up,n);F l=1/sqrtf(dot(tx,tx));tx=v(tx.x*l,tx.y*l,tx.z*l);V ty=cross(n,tx);F s[3]={0},dd[3]={0},W=0;
  #define PUT(L,dir,w) {F q_=((L)[0]*.3f+(L)[1]*.59f+(L)[2]*.11f)*(w);for(int k=0;k<3;k++)s[k]+=(L)[k]*(w);dd[0]+=q_*(dir).x;dd[1]+=q_*(dir).y;dd[2]+=q_*(dir).z;W+=q_;}
  for(int q=0;q<NR;q++){F u=(q+.5f)/NR,w=q*2.39996323f,r=sqrtf(u),z=sqrtf(1-u);V d=mad(mad(v(n.x*z,n.y*z,n.z*z),tx,r*cosf(w)),ty,r*sinf(w));if(fabsf(d.x)<1e-5f)d.x=1e-5f;if(fabsf(d.y)<1e-5f)d.y=1e-5f;if(fabsf(d.z)<1e-5f)d.z=1e-5f;F tm=200;int g=hit(o,d,&tm,0);F L[3]={0,0,0};if(g<0){if(d.y>.25f)memcpy(L,SKY,12);else if(d.z<0)memcpy(L,WIN,12);}else if(alb[g].x>=0)shine(g,d,tm,o,sun,L,1);PUT(L,d,3.14159265f/NR)}
  if(street)for(int y=0;y<6;y++)for(int x=0;x<6;x++){F jx=(x+.5f+.35f*sinf(y*2.4f))/6,jy=(y+.5f+.35f*sinf(x*1.9f+1))/6;V q=v(QA[0]-.004f,QA[1]+(QB[1]-QA[1])*jy,QA[2]+(QB[2]-QA[2])*jx);V d=sub(q,o);F d2=dot(d,d),D=sqrtf(d2);d=v(d.x/D,d.y/D,d.z/D);F cs=dot(d,n);if(cs<=0||d.x<=0)continue;F tm=D-.012f;if(tm>0&&hit(o,d,&tm,1)>=0)continue;F w=cs*d.x*(QB[1]-QA[1])*(QB[2]-QA[2])/(d2+.02f)/36;PUT(DAY,d,w)}
  for(int k=0;k<cl;k++){V C=*(V*)(CL+k*4);V z=sub(C,o);if(dot(z,z)>36||dot(z,n)<-.08f)continue;for(int j=0;j<7;j++){F an=j*2.4f,y=1-2*(j+.5f)/7,rr=sqrtf(1-y*y)*.05f;V d=sub(v(C.x+cosf(an)*rr,C.y+y*.03f,C.z+sinf(an)*rr),o);F d2=dot(d,d),D=sqrtf(d2);d=v(d.x/D,d.y/D,d.z/D);F cs=dot(d,n);if(cs<=0)continue;F tm=D-.02f;if(tm>0&&hit(o,d,&tm,1)>=0)continue;PUT(CLAMP,d,CL[k*4+3]*.38f/(d2+.03f)*cs/7)}}
  for(int k=0;k<nl;k++){V z=sub(*(V*)(lm+k*4),o);F d2=dot(z,z),rad=lm[k*4+3]>5?14:7;if(d2>rad*rad)continue;F D=sqrtf(d2);V d=v(z.x/D,z.y/D,z.z/D);F cs=dot(d,n);if(cs<=0)continue;F tm=D-.35f;if(tm>0&&hit(o,d,&tm,1)>=0)continue;F fa=1-D/rad;PUT(LAMP,d,lm[k*4+3]/(d2+.45f)*fa*fa*1.25f*cs)}
  if(W>0)for(int k=0;k<3;k++)dd[k]/=W;memcpy(O+i*6,s,12);memcpy(O+i*6+3,dd,12);}
 f=fopen(a[5],"wb");fwrite(O,24,cv,f);fclose(f);return 0;}
