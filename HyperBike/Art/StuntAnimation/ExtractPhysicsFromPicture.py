from PIL import Image
import math,os

"""Bike
intensityToShape = {
		251:'BackArm',
		121:'RearWheel',
		252:'Body',
		253:'FrontArm',
		254:'FrontWheel'
		}

im = Image.open('TracersAlone.png')
"""

intensityToShape = {
		#Driver
		255:'Head',
		200:'Chest',
		145:'UpperArmRight',
		60:'UpperArmLeft',
		140:'LowerArmRight',
		40:'LowerArmLeft',
		129:'UpperLegRight',
		150:'UpperLegLeft',
		235:'LowerLegRight',
		100:'LowerLegLeft',
		80:'FootLeft',
		85:'FootRight',

		#Bike
		251:'BackShaft',
		121:'BackWheel',
		252:'Body',
		253:'FrontShaft',
		254:'FrontWheel'
		}


myfile = open('Stunt_A.posang','w')

prevPosAng = {}
curPosAng = {}

for imgIndex in xrange(1,100000):

	if os.path.isfile(('moto_stunt_A_frame_%03d.png'%imgIndex))==False:
		break

	im = Image.open( ('moto_stunt_A_frame_%03d.png'%imgIndex) )

	redPixelCountSums = {}
	greenPixelCountSums = {}

	for x in xrange(0,im.size[0]):
		for y in xrange(0,im.size[1]):
			point = (x,y)
			pixel = im.getpixel(point)
			if len(pixel)<4 or pixel[3]>128:
				if pixel[0]>0 and pixel[1]==0 and pixel[2]==0:
					if pixel[0] not in intensityToShape:
						continue
					print 'RED PIXEL',pixel,point
					curCountSum = redPixelCountSums.get(pixel[0],(0,(0,0)))
					redPixelCountSums[pixel[0]] = (
							curCountSum[0]+1,
							(curCountSum[1][0]+x,curCountSum[1][1]+y)
							)
					print redPixelCountSums[pixel[0]]
				elif pixel[0]==0 and pixel[1]>0 and pixel[2]==0:
					if pixel[1] not in intensityToShape:
						continue
					print 'GREEN PIXEL',pixel,point
					curCountSum = greenPixelCountSums.get(pixel[1],(0,(0,0)))
					greenPixelCountSums[pixel[1]] = (
							curCountSum[0]+1,
							(curCountSum[1][0]+x,curCountSum[1][1]+y)
							)
					print greenPixelCountSums[pixel[1]]
	
	
	
	centerX=0
	for index,countSum in redPixelCountSums.iteritems():
		if index!=252:
			continue
		#First we have to handle the bike body so we can get the global center
		#Get the average position in pixel space
		average = (countSum[1][0]/countSum[0],countSum[1][1]/countSum[0])
	
		#Translate to physics space (0,0 is on the bottom)
		centerX = average[0]
		position = (0,average[1]-im.size[1])
	
		#Get the average for the green pixel
		countSum = greenPixelCountSums[index]
		average = (countSum[1][0]/countSum[0],countSum[1][1]/countSum[0])
		
		#Translate to physics space (0,0 is on the bikeX,bottom)
		shiftPosition = (average[0]-centerX,average[1]-im.size[1])
		
		#Extract the angle from the two colored dots
		angle = math.atan2(shiftPosition[1]-position[1],shiftPosition[0]-position[0])

		curPosAng[index] = (position,angle)
	
	
	
	for index,countSum in redPixelCountSums.iteritems():
		if index==252:
			continue
		#Get the average position in pixel space
		average = (countSum[1][0]/countSum[0],countSum[1][1]/countSum[0])

		#Translate to physics space (0,0 is on the bottom)
		position = (average[0]-centerX,average[1]-im.size[1])

		#Get the average for the green pixel
		countSum = greenPixelCountSums[index]
		average = (countSum[1][0]/countSum[0],countSum[1][1]/countSum[0])
	
		#Translate to physics space (0,0 is on the bikeX,bottom)
		shiftPosition = (average[0]-centerX,average[1]-im.size[1])

		#Extract the angle from the two colored dots
		angle = math.atan2(shiftPosition[1]-position[1],shiftPosition[0]-position[0])

		curPosAng[index] = (position,angle)

	if len(prevPosAng):
		for x in xrange(1,5):
			t = x/5.0
			oppt = 1.0-t
			myfile.write("FRAME 0 0 0.0\n")
			for index in redPixelCountSums.iterkeys():
				myfile.write(intensityToShape[index])
				myfile.write(' ')
				myfile.write(str( prevPosAng[index][0][0]*oppt + curPosAng[index][0][0]*t ))
				myfile.write(' ')
				myfile.write(str( prevPosAng[index][0][1]*oppt + curPosAng[index][0][1]*t ))
				myfile.write(' ')
				firstPair = (prevPosAng[index][1],curPosAng[index][1])
				secondPair = ((prevPosAng[index][1]+2*math.pi),curPosAng[index][1])
				thirdPair = (prevPosAng[index][1],(curPosAng[index][1]+2*math.pi))

				if abs(firstPair[0]-firstPair[1])<=abs(secondPair[0]-secondPair[1]) and \
				   abs(firstPair[0]-firstPair[1])<=abs(thirdPair[0]-thirdPair[1]):
					myfile.write(str( firstPair[0]*oppt + firstPair[1]*t ))
				elif abs(secondPair[0]-secondPair[1])<=abs(firstPair[0]-firstPair[1]) and \
				   abs(secondPair[0]-secondPair[1])<=abs(thirdPair[0]-thirdPair[1]):
					myfile.write(str( secondPair[0]*oppt + secondPair[1]*t ))
				elif abs(thirdPair[0]-thirdPair[1])<=abs(secondPair[0]-secondPair[1]) and \
				   abs(thirdPair[0]-thirdPair[1])<=abs(firstPair[0]-firstPair[1]):
					myfile.write(str( thirdPair[0]*oppt + thirdPair[1]*t ))

				myfile.write('\n')

	myfile.write("FRAME 0 0 0.0\n")
	for index in redPixelCountSums.iterkeys():
		myfile.write(intensityToShape[index])
		myfile.write(' ')
		myfile.write(str(curPosAng[index][0][0]))
		myfile.write(' ')
		myfile.write(str(curPosAng[index][0][1]))
		myfile.write(' ')
		myfile.write(str(curPosAng[index][1]))
		myfile.write('\n')
		print 'INDEX:',index,'OBJECT:',intensityToShape[index],'DATA:',position,angle

	prevPosAng = curPosAng
	curPosAng = {}
		
