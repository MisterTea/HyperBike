#import <Cocoa/Cocoa.h>

@implementation NSApplication (SFML)

-(void)processEvent {
	NSEvent *event = nil;
	while (event = [self nextEventMatchingMask:NSAnyEventMask
									 untilDate:nil
										inMode:NSDefaultRunLoopMode
									   dequeue:YES]) {
		[self sendEvent:event];
	}
}

@end

