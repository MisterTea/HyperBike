import sys,os

infile = open("dist.male.first.txt",'r')
outfile = open("RandomNames.dat",'w')

while True:
	line = infile.readline()
	if len(line)==0:
		break
	print line.split()
	name = line.split()[0]
	chanceToPick = float(line.split()[2])/84.465
	outfile.write(name+' '+str(chanceToPick)+'\n')
