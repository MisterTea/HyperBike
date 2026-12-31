#pragma once

template<class T>
class TriBufferSwap
{
public:
	int presentBufferOffset;
	T *past;
	T *present;
	T *future;
	int bufferSize;

	TriBufferSwap(int _bufferSize)
		:
		presentBufferOffset(0),
		bufferSize(_bufferSize)
	{
		past = new T[bufferSize];
		present = new T[bufferSize];
		future = new T[bufferSize];
	}

	T* get(int timeToGet)
	{
		int shiftTime = timeToGet - presentBufferOffset;
		if(shiftTime>=0)
		{
			if(shiftTime>=bufferSize*2)
			{
				throw CREATE_LOCATEDEXCEPTION_INFO("OOPS");
			}
			else if(shiftTime>=bufferSize)
			{
				return &future[shiftTime-bufferSize];
			}
			else
			{
				return &present[shiftTime];
			}
		}
		else if(shiftTime<-bufferSize)
		{
			throw CREATE_LOCATEDEXCEPTION_INFO("OOPS");
		}
		else
		{
			return &past[shiftTime+bufferSize];
		}
	}

	void advance(bool clean)
	{
		T *newFuture = past;
		if(clean)
		{
			memset(newFuture,0,sizeof(T)*bufferSize);
		}
		past = present;
		present = future;
		future = newFuture;
		presentBufferOffset += bufferSize;
	}
};

