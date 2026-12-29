"""Compile the two production shader programs on Mesa EGL / OpenGL ES 3.

Optional local check: EGL_PLATFORM=surfaceless python3 tests/shaders.py
"""
from ctypes import CDLL, POINTER, byref, c_char_p, c_float, c_int, c_ubyte, c_uint, c_void_p, create_string_buffer
from pathlib import Path
import re

root = Path(__file__).resolve().parents[1]
egl = CDLL("libEGL.so.1")
gl = CDLL("libGLESv2.so.2")

def signature(lib, name, result, *args):
    f = getattr(lib, name)
    f.restype, f.argtypes = result, args
    return f

display = signature(egl, "eglGetDisplay", c_void_p, c_void_p)(None)
assert display and signature(egl, "eglInitialize", c_uint, c_void_p, POINTER(c_int), POINTER(c_int))(display, None, None)
assert signature(egl, "eglBindAPI", c_uint, c_uint)(0x30A0)
config, count = c_void_p(), c_int()
attribs = (c_int*11)(0x3040, 0x0040, 0x3033, 0x0001, 0x3024, 8, 0x3021, 8, 0x3025, 24, 0x3038)
assert signature(egl, "eglChooseConfig", c_uint, c_void_p, POINTER(c_int), POINTER(c_void_p), c_int, POINTER(c_int))(display, attribs, byref(config), 1, byref(count))
assert count.value == 1
context = signature(egl, "eglCreateContext", c_void_p, c_void_p, c_void_p, c_void_p, POINTER(c_int))(display, config, None, (c_int*3)(0x3098, 3, 0x3038))
surface = signature(egl, "eglCreatePbufferSurface", c_void_p, c_void_p, c_void_p, POINTER(c_int))(display, config, (c_int*5)(0x3057, 16, 0x3056, 16, 0x3038))
assert context and surface and signature(egl, "eglMakeCurrent", c_uint, c_void_p, c_void_p, c_void_p, c_void_p)(display, surface, surface, context)
shader_create = signature(gl, "glCreateShader", c_uint, c_uint)
shader_source = signature(gl, "glShaderSource", None, c_uint, c_int, POINTER(c_char_p), POINTER(c_int))
sources = [
  re.findall(r"`(#version 300 es.*?)`", (root / "dist/src/renderer.js").read_text(), re.S),
  re.findall(r"`(#version 300 es.*?)`", (root / "dist/abyss.js").read_text(), re.S),
]
def link(label, pair):
    assert len(pair) == 2, label
    program = signature(gl, "glCreateProgram", c_uint)()
    for kind, source in zip((0x8B31, 0x8B30), pair):
        shader = shader_create(kind)
        shader_source(shader, 1, byref(c_char_p(source.encode())), None)
        gl.glCompileShader(shader)
        status, log = c_int(), create_string_buffer(16384)
        gl.glGetShaderiv(shader, 0x8B81, byref(status))
        gl.glGetShaderInfoLog(shader, len(log), None, log)
        assert status.value, log.value.decode()
        gl.glAttachShader(program, shader)
    gl.glLinkProgram(program)
    status, log = c_int(), create_string_buffer(16384)
    gl.glGetProgramiv(program, 0x8B82, byref(status))
    gl.glGetProgramInfoLog(program, len(log), None, log)
    assert status.value, log.value.decode()
    print(f"Compiled and linked {label}")
    return program


link("scene and models", sources[0])
program = link("compositor", sources[1])

# Feed the actual compositor a uniform premultiplied RGBA scene, then read
# postcard-sized pixels back. This exercises the real full-screen triangle.
gl.glUseProgram(program)
texture = c_uint()
gl.glGenTextures(1, byref(texture))
gl.glBindTexture(0x0DE1, texture)
gl.glTexParameteri(0x0DE1, 0x2801, 0x2601)
gl.glTexParameteri(0x0DE1, 0x2800, 0x2601)
gl.glTexParameteri(0x0DE1, 0x2802, 0x812F)
gl.glTexParameteri(0x0DE1, 0x2803, 0x812F)
source = (c_ubyte*4)(78, 123, 151, 190)
gl.glTexImage2D(0x0DE1, 0, 0x8058, 1, 1, 0, 0x1908, 0x1401, source)
uniform = signature(gl, "glGetUniformLocation", c_int, c_uint, c_char_p)
gl.glUniform1i(uniform(program, b"scene"), 0)
gl.glUniform2f(uniform(program, b"texel"), c_float(1/16), c_float(1/16))
gl.glUniform1f(uniform(program, b"submerged"), c_float(1))
gl.glUniform1f(uniform(program, b"glow"), c_float(.68))
gl.glViewport(0, 0, 16, 16)
gl.glDrawArrays(4, 0, 3)
pixel = (c_ubyte*4)()
gl.glReadPixels(8, 8, 1, 1, 0x1908, 0x1401, pixel)
assert gl.glGetError() == 0
assert 60 < pixel[0] < pixel[1] < pixel[2] <= pixel[3], list(pixel)
assert 190 <= pixel[3] < 225, list(pixel)
print(f"Compositor rendered and preserved premultiplied alpha: {list(pixel)}")

# Exercise the exact scene optics on the GPU with known water paths.
fragment = sources[0][1]
optics = fragment[fragment.index("float wetFraction("):fragment.index("void main()")]
probe = link("water optics", [sources[1][0], """#version 300 es
precision highp float;
uniform vec3 pathData;
out vec4 result;
""" + optics + """
void main(){
 float wet=wetFraction(pathData.y,pathData.z);
 result=vec4(waterTransmission(pathData.x*wet),wet);
}"""])
gl.glUseProgram(probe)
location = uniform(probe, b"pathData")


def sample(distance, start=10, end=10):
    gl.glUniform3f(location, c_float(distance), c_float(start), c_float(end))
    gl.glDrawArrays(4, 0, 3)
    gl.glReadPixels(8, 8, 1, 1, 0x1908, 0x1401, pixel)
    assert gl.glGetError() == 0
    return tuple(pixel)


assert sample(80, 105, 110) == (255, 255, 255, 0)
assert sample(4) == (255, 255, 255, 255)
crossing = sample(80, 110, 90)
assert crossing == sample(80, 90, 110)
assert crossing[:3] == sample(40)[:3] and 127 <= crossing[3] <= 128
values = [sample(d)[:3] for d in (4, 9, 14, 30, 60, 120)]
for channel in zip(*values):
    assert all(a > b for a, b in zip(channel, channel[1:]))
assert all(r < g < b for r, g, b in values[1:])
print("Passed waterline crossing and spectral attenuation", values)

# Read actual animated offsets at both ends of the route. Override only
# raster placement so even an incorrectly displaced vertex is sampled.
vertex = sources[0][0].rsplit("}", 1)[0] + """
 gl_Position=vec4(.0625,.0625,0.,1.);
 gl_PointSize=1.;
}"""
jelly = link("jellyfish motion", [vertex, """#version 300 es
precision highp float;
in vec3 worldPoint;
uniform vec3 actorOrigin;
out vec4 result;
void main(){ result=vec4(.5+.25*(worldPoint-actorOrigin),1.); }
"""])
gl.glUseProgram(jelly)
gl.glUniform1i(uniform(jelly, b"actor"), 12)
basis = uniform(jelly, b"actorBasis")
origin = uniform(jelly, b"actorOrigin")
motion = uniform(jelly, b"swimMotion")


def offset(point, phase, z, scale=1):
    gl.glUniformMatrix3fv(basis, 1, 0, (c_float*9)(scale,0,0, 0,scale,0, 0,0,scale))
    gl.glUniform3f(origin, c_float(-3), c_float(6), c_float(z))
    gl.glUniform4f(motion, c_float(phase), c_float(0), c_float(0), c_float(0))
    gl.glVertexAttrib3f(0, *map(c_float, point))
    gl.glClear(0x4000)
    gl.glDrawArrays(0, 0, 1)
    gl.glReadPixels(8, 8, 1, 1, 0x1908, 0x1401, pixel)
    assert gl.glGetError() == 0 and pixel[3] == 255
    return tuple((v/255-.5)*4 for v in pixel[:3])


for phase in (0, 1.57, 3.14, 4.71):
    for point in ((0,0,0), (.6,0,0), (0,.52,0), (.18,-1.5,0)):
        near = offset(point, phase, 14)
        far = offset(point, phase, 456)
        small = offset(point, phase, 456, .41)
        assert all(abs(a-b)<.02 and abs(.41*a-c)<.02 for a,b,c in zip(near,far,small))
        if point == (0,0,0):
            assert max(map(abs, far)) < .01
assert offset((.6,0,0), 1.57, 456)[0] < offset((.6,0,0), 4.71, 456)[0] - .12
assert offset((0,.52,0), 1.57, 456)[1] > offset((0,.52,0), 4.71, 456)[1] + .12
print("Passed jellyfish pivot, scale, pulse and translation checks")

# Isolate the actual coverage function from the scene shader. A foreground
# pipe must reveal the player without cutting into scenery behind them.
coverage = fragment[fragment.index("float pipeCoverage("):fragment.index("float wetFraction(")]
sightline = link("pipe visibility", [sources[1][0], """#version 300 es
precision highp float;
uniform vec3 pipePoint;
uniform vec3 player;
out vec4 result;
""" + coverage + """
void main(){ result=vec4(pipeCoverage(pipePoint,player)); }
"""])
gl.glUseProgram(sightline)


def opacity(point, player=(0, 0, 9)):
    gl.glUniform3f(uniform(sightline, b"pipePoint"), *map(c_float, point))
    gl.glUniform3f(uniform(sightline, b"player"), *map(c_float, player))
    gl.glDrawArrays(4, 0, 3)
    gl.glReadPixels(8, 8, 1, 1, 0x1908, 0x1401, pixel)
    assert gl.glGetError() == 0
    return pixel[0]


assert opacity((0, 0, 4)) == 0
assert opacity((0, 0, 10)) == opacity((0, 0, -2)) == 255
assert opacity((1, 0, 4)) == 255
assert 0 < opacity((.6, 0, 4)) < opacity((.8, 0, 4)) < 255
assert 0 < opacity((0, 0, 8.5)) < 255
assert opacity((3, -1, 2), (6, -2, 4)) == 0
assert opacity((0, 0, 0), (0, 0, 0)) == 255
print("Passed foreground pipe, feather, rotated view and background checks")

# Compare the production closed-form light integral with a dense midpoint
# reference, including rays parallel to a curtain and reversed endpoints.
import math
post = sources[1][1]
shaft_fn = post[post.index("float curtainMean("):post.index("float distanceAt(")]
shafts = link("solar curtains", [sources[1][0], """#version 300 es
precision highp float;
uniform vec4 line;
uniform float time;
out vec4 result;
""" + shaft_fn + """
void main(){ result=vec4(broadShafts(line.xy,line.zw,time),crossingLight(line.xy,line.zw,time),0.,1.); }
"""])
gl.glUseProgram(shafts)


def curtain(x, z, dx, dz, t, channel=0):
    gl.glUniform4f(uniform(shafts, b"line"), *map(c_float, (x,z,dx,dz)))
    gl.glUniform1f(uniform(shafts, b"time"), c_float(t))
    gl.glDrawArrays(4, 0, 3)
    gl.glReadPixels(8, 8, 1, 1, 0x1908, 0x1401, pixel)
    assert gl.glGetError() == 0
    return pixel[channel]


for x,z,t in [(0,0,0), (-4,16,12), (43,462,713)]:
    for dx,dz in [(0,0), (.36,.91), (.001,0), (3,-7), (-36,9), (34,38)]:
        start = .91*x-.36*z+.19*t
        span = .91*dx-.36*dz
        reference = sum((.5+.5*math.cos(start+span*(i+.5)/1024))**2 for i in range(1024))/1024
        value = curtain(x,z,dx,dz,t)
        assert abs(value-255*reference) <= 1
        assert abs(value-curtain(x+dx,z+dz,-dx,-dz,t)) <= 1
        start = .72*x+1.17*z-.23*t
        span = .72*dx+1.17*dz
        reference = sum((.5+.5*math.cos(start+span*(i+.5)/1024))**2 for i in range(1024))/1024
        value = curtain(x,z,dx,dz,t,1)
        assert abs(value-255*reference) <= 1
        assert abs(value-curtain(x+dx,z+dz,-dx,-dz,t,1)) <= 1
print("Passed solar and crossing curtain reference and reversal checks")

# Probe the production pane at normal, oblique and grazing incidence.
scene = sources[0][1]
pane_fn = scene[scene.index("float recessLight("):scene.index("void main()")]
pane = link("recessed windows", [sources[1][0], """#version 300 es
precision highp float;
uniform vec4 ray;
out vec4 result;
""" + pane_fn + """
void main(){ result=vec4(.5*recessLight(ray.xy,vec3(ray.z,0.,ray.w))); }
"""])
gl.glUseProgram(pane)
def light(x,y,vx,vz):
    gl.glUniform4f(uniform(pane,b"ray"), *map(c_float,(x,y,vx,vz)))
    gl.glDrawArrays(4,0,3)
    gl.glReadPixels(8,8,1,1,0x1908,0x1401,pixel)
    assert gl.glGetError() == 0
    return pixel[0]

assert light(0,.34,0,1) > light(0,-.8,0,1) > light(1,-1,0,1)
assert light(.6,.34,.8,.6) > light(-.6,.34,.8,.6) + 70
assert light(.6,.34,.8,.6) == light(-.6,.34,-.8,-.6)
assert 0 < light(0,0,1,0) < 60
print("Passed window falloff, parallax and grazing angles")

# Moving along the light direction must preserve the caustic phase.
web_fn = scene[scene.index("float sunWeb("):scene.index("void main()")]
web = link("solar caustics", [sources[1][0], """#version 300 es
precision highp float;
uniform vec4 probe;
out vec4 result;
""" + web_fn + """
void main(){ result=vec4(.5*sunWeb(probe.xyz,probe.w,8.)); }
"""])
gl.glUseProgram(web)
def caustic(x,y,z,t):
    gl.glUniform4f(uniform(web,b"probe"), *map(c_float,(x,y,z,t)))
    gl.glDrawArrays(4,0,3)
    gl.glReadPixels(8,8,1,1,0x1908,0x1401,pixel)
    assert gl.glGetError() == 0
    return pixel[0]

samples=[]
for i in range(24):
    x,z,t=i*.31,12+i*.8,i*.47
    a=caustic(x,0,z,t)
    assert abs(a-caustic(x-5.1,10,z-3.2,t)) <= 1
    assert a==caustic(x,0,z,t)
    samples.append(abs(a-caustic(x,0,z,t+1)))
assert max(samples)>15
print("Passed caustic alignment, frozen time and motion checks")

# Production texture bytes, addressing and slopes. This catches sampler type
# and coordinate errors not detectable from shader compilation alone.
import subprocess
volume = subprocess.check_output(["node", "-e", 'eval(require("fs").readFileSync("dist/abyss.js","utf8")+"\\nprocess.stdout.write(Buffer.from(mineralVolumeData()))")'], cwd=root)
assert len(volume) == 32**3*4
volume_fn = scene[scene.index("float grain("):scene.index("// Pipe metal")]
mineral = link("mineral volume", [sources[1][0], """#version 300 es
precision highp float;
uniform highp sampler3D mineralVolume;
uniform vec3 coord;
out vec4 result;
""" + volume_fn + """
void main(){ result=vec4(grain(coord),.5+.5*mineralNormal(vec3(0,1,0),coord,.4)); }
"""])
gl.glUseProgram(mineral)
tex = c_uint()
gl.glGenTextures(1, byref(tex))
gl.glActiveTexture(0x84C3)
gl.glBindTexture(0x806F, tex)
for axis in (0x2802,0x2803,0x8072):
    gl.glTexParameteri(0x806F, axis, 0x2901)
gl.glTexParameteri(0x806F, 0x2801, 0x2703)
gl.glTexParameteri(0x806F, 0x2800, 0x2601)
gl.glTexImage3D(0x806F, 0, 0x8058, 32, 32, 32, 0, 0x1908, 0x1401, (c_ubyte*len(volume)).from_buffer_copy(volume))
gl.glGenerateMipmap(0x806F)
gl.glUniform1i(uniform(mineral, b"mineralVolume"), 3)
def relief(x,y,z):
    gl.glUniform3f(uniform(mineral, b"coord"), *map(c_float,(x,y,z)))
    gl.glDrawArrays(4,0,3)
    gl.glReadPixels(8,8,1,1,0x1908,0x1401,pixel)
    assert gl.glGetError() == 0
    return tuple(pixel)

readings=[]
for x,y,z in [(0,0,0),(31,31,31),(6,12,22),(11,28,2)]:
    sample=relief(x,y,z)
    assert sample==relief(x+32,y-32,z+32)
    assert abs(sample[0]-volume[4*(x+32*(y+32*z))])<=1
    assert sample[2]>=235
    readings.append(sample)
assert len(set(readings))==len(readings)
assert any(abs(p[1]-128)>5 or abs(p[3]-128)>5 for p in readings)
print("Passed mineral texture texel, slope and seamless addressing checks")

gl.glUseProgram(jelly)
gl.glUniform1i(uniform(jelly,b"actor"),2)
gl.glVertexAttrib1f(4,c_float(5))
base=(0,.14,.15)
tip=(0,.52,.46)
assert max(abs(a-b) for a,b in zip(offset(base,0,14),offset(base,2.7,14)))<.02
assert offset(tip,2.7,14)[0]>offset(tip,0,14)[0]+.045
assert offset(tip,0,14)[2]>offset(tip,5.4,14)[2]+.055
print("Passed Mote flex, fixed root and lantern travel")

# Compare the actual vertex shader to the CPU deformation used for fallback
# and rig attachments over several body regions and animation phases.
import json
samples=json.loads(subprocess.check_output(["node","-e",'''
eval(require("fs").readFileSync("dist/abyss.js","utf8")+`\nconst probes=[];
for(const [actor,region,p] of [[1,0,[.1,.2,-1.3]],[1,0,[.1,.2,1.1]],[1,1,[.9,-.2,-.25]],[1,2,[-.3,.52,-1.1]],[1,4,[.85,-.06,-1.75]],[2,1,[.23,.1,-.4]],[2,5,[0,.52,.46]],[2,3,[.04,0,-.7]]])
 for(const beat of [0,1.8,4.2]){
  const m=actor===1?[beat,.15,-.13,.21]:[beat,3.8,0,0];
  const result=actor===1?solaLocalPose(...p,region,m):moteLocalPose(...p,region,beat);
  probes.push({actor,region,p,m,result});
 }
process.stdout.write(JSON.stringify(probes))`);
'''],cwd=root))
gl.glUseProgram(jelly)
for test in samples:
    gl.glUniform1i(uniform(jelly,b"actor"),test["actor"])
    gl.glVertexAttrib1f(4,c_float(test["region"]))
    gl.glUniformMatrix3fv(basis,1,0,(c_float*9)(1,0,0,0,1,0,0,0,1))
    gl.glUniform3f(origin,c_float(-3),c_float(6),c_float(14))
    gl.glUniform4f(motion,*map(c_float,test["m"]))
    gl.glVertexAttrib3f(0,*map(c_float,test["p"]))
    gl.glClear(0x4000);gl.glDrawArrays(0,0,1)
    gl.glReadPixels(8,8,1,1,0x1908,0x1401,pixel)
    assert gl.glGetError()==0 and pixel[3]==255
    actual=[(v/255-.5)*4 for v in pixel[:3]]
    assert max(abs(a-b) for a,b in zip(actual,test["result"]))<.012,(test,actual)
print("Passed CPU / GPU animation-region parity")

gate_fn=scene[scene.index("float refractionGate("):scene.index("float pipeCoverage(")]
gate=link("depth-aware refraction", [sources[1][0],"""#version 300 es
precision highp float;
uniform vec3 sampleInfo;
out vec4 result;
""" + gate_fn + """
void main(){ result=vec4(refractionGate(sampleInfo.x,sampleInfo.y,sampleInfo.z)); }
"""])
gl.glUseProgram(gate)
def transmit(surface,background,coverage=1.):
    gl.glUniform3f(uniform(gate,b"sampleInfo"),c_float(1-.24/surface),c_float(1-.24/background),c_float(coverage))
    gl.glDrawArrays(4,0,3);gl.glReadPixels(8,8,1,1,0x1908,0x1401,pixel)
    assert gl.glGetError()==0
    return pixel[0]
assert transmit(3,2)==transmit(3,3)==transmit(3,50)==0
assert transmit(3,5)==255 and transmit(3,5,0)==0
assert 0<transmit(3,17)<255
assert 0<transmit(3,3.3)<255
print("Passed foreground rejection, shallow transmission and deep-water extinction")
